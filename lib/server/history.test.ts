import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import { buildHistory, condense, FULL_DETAIL, type StoredMessage } from '@/lib/server/history';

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
    expect(out[0].parts).toEqual([{ type: 'text', text: 'done\n[set_rule {"path":"targets.gym_min","value":"45"} → ok]' }]);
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
