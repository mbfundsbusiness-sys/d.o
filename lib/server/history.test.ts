import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import { buildHistory, condense, FULL_DETAIL, scrub, withCurrentState, type StoredMessage } from '@/lib/server/history';

const msg = (i: number, over: Partial<StoredMessage> = {}): StoredMessage => ({
  id: `m${i}`,
  assistant: 'ea',
  role: i % 2 ? 'assistant' : 'user',
  parts: [{ type: 'text', text: `text ${i}` }],
  created_at: `2026-12-01T10:${String(i % 60).padStart(2, '0')}:00Z`,
  ...over,
});

const toolPart = { type: 'tool-set_rule', toolCallId: 'c1', state: 'output-available', input: { path: 'targets.gym_min', value: '45' }, output: { ok: true } } as unknown as UIMessage['parts'][number];

describe('chat history', () => {
  it('keeps every message, from every assistant, in order', () => {
    const stored = Array.from({ length: 100 }, (_, i) => msg(i, i % 10 === 0 ? { assistant: 'finance' } : {}));
    const out = buildHistory(stored, 'ea', []);
    expect(out).toHaveLength(100);
    expect(out[0].id).toBe('m0');
    expect((out[0].parts[0] as { text: string }).text).toMatch(/^\[Finance chat, .*\] text 0$/);
  });

  it('shortens old tool calls to one line but keeps recent ones in full', () => {
    const old = msg(1, { parts: [{ type: 'text', text: 'done' }, toolPart] });
    const recent = Array.from({ length: FULL_DETAIL }, (_, i) => msg(i + 2, i === FULL_DETAIL - 1 ? { parts: [toolPart] } : {}));
    const out = buildHistory([old, ...recent], 'ea', []);
    expect(out[0].parts).toEqual([{ type: 'text', text: '[2026-12-01 10:01] done\n[set_rule {"path":"targets.gym_min","value":"45"} → ok]' }]);
    expect(out[out.length - 1].parts[0]).toBe(toolPart);
  });

  it('adds the new messages the client sent and skips ones already stored', () => {
    const stored = [msg(0), msg(1)];
    const pending: UIMessage[] = [{ id: 'm1', role: 'assistant', parts: [] }, { id: 'new', role: 'user', parts: [{ type: 'text', text: 'hi' }] }];
    expect(buildHistory(stored, 'ea', pending).map((m) => m.id)).toEqual(['m0', 'm1', 'new']);
  });

  it('drops a tool call that never got a result', () => {
    const broken = { type: 'tool-set_rule', toolCallId: 'c2', state: 'input-available', input: {} } as unknown as UIMessage['parts'][number];
    const out = buildHistory([msg(1, { parts: [{ type: 'text', text: 'x' }, broken] })], 'ea', []);
    expect(out[0].parts).toEqual([{ type: 'text', text: 'x' }]);
  });

  it('condenses errors as errors', () => {
    const err = { type: 'tool-set_rule', state: 'output-available', input: {}, output: { error: 'bad' } } as unknown as UIMessage['parts'][number];
    expect(condense([err])).toBe('[set_rule {} → error: bad]');
  });
});

describe('removed features', () => {
  it('leaves free-time lines out of what the model sees, keeping the rest', () => {
    const text = 'Gym is done for today.\nYou earned 0m free time today. Your bank is -40h 26m; your streak is 0 days.\nBank: -76h 21m. Streak: 0 days.\nTomorrow wake is 09:00.';
    const out = buildHistory([msg(1, { parts: [{ type: 'text', text }] })], 'ea', []);
    expect((out[0].parts[0] as { text: string }).text).toBe('Gym is done for today.\nTomorrow wake is 09:00.');
  });

  it('drops the removed reward tools and a message that was only about free time', () => {
    const reward = { type: 'tool-redeem_reward', state: 'output-available', input: {}, output: { ok: true } } as unknown as UIMessage['parts'][number];
    const stored = [msg(1, { parts: [{ type: 'text', text: 'Free time: -154h 2m banked.' }, reward] }), msg(2)];
    expect(buildHistory(stored, 'ea', []).map((m) => m.id)).toEqual(['m2']);
  });

  it('keeps ordinary mentions of banks and balances', () => {
    expect(scrub('Move £50 from the bank account to the Oanda pot.')).toBe('Move £50 from the bank account to the Oanda pot.');
  });
});

describe('current state note', () => {
  it('goes on the newest user message only, in the model view', () => {
    const h: UIMessage[] = [
      { id: 'a', role: 'user', parts: [{ type: 'text', text: 'old' }] },
      { id: 'b', role: 'assistant', parts: [{ type: 'text', text: 'reply' }] },
      { id: 'c', role: 'user', parts: [{ type: 'text', text: 'new' }] },
    ];
    const out = withCurrentState(h, 'Rules: gym=90');
    expect(out[0]).toBe(h[0]);
    expect(out[2].parts).toHaveLength(2);
    expect((out[2].parts[1] as { text: string }).text).toContain('Rules: gym=90');
    expect(h[2].parts).toHaveLength(1);
  });

  it('drops old reasoning parts', () => {
    const reasoning = { type: 'reasoning', text: 'bank is -154h' } as unknown as UIMessage['parts'][number];
    const out = buildHistory([msg(1, { parts: [reasoning, { type: 'text', text: 'hi' }] })], 'ea', []);
    expect(out[0].parts).toEqual([{ type: 'text', text: 'hi' }]);
  });

  describe('inflated block counts', () => {
    it.each([
      '- Trading **1 of 277 blocks (0%)** — your stated number-one priority.',
      '- Study: 0 of 56. Gym: no completed sessions against 5 a week.',
      'Over 28 days, you’ve logged 0/284 trading blocks and 0/58 study blocks.',
      'Shift days: **0 of 61** blocks done.',
      'Yesterday: zero of 12 blocks done. You skipped both hours of economics.',
      'You completed none of the six planned work blocks.',
    ])('drops %s', (line) => {
      expect(scrub(`Keep this.\n${line}\nAnd this.`)).toBe('Keep this.\nAnd this.');
    });
    it.each([
      'Done — **BotCouncil launch fund is now £41 of £41 (100%)**.',
      'BTC dominance at 55.3%, ETH 11.0%.',
      'Trading 2–3h a day, Mon–Fri, gym 1–2h.',
      'Your 09:30–12:30 trading block is next.',
    ])('keeps %s', (line) => {
      expect(scrub(line)).toBe(line);
    });
  });
});
