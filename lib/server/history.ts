import type { UIMessage } from 'ai';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AssistantKey } from '@/lib/supabase/types';

// Every assistant sees the user's whole history, from every assistant, on every
// turn. All text is kept word for word. Tool calls keep their full input and
// output only in the most recent turns of the current chat; older ones shrink to
// one line, because they are most of the bulk and the live data in the system
// prompt already shows the current state.

export type StoredMessage = { id: string; assistant: AssistantKey; role: UIMessage['role']; parts: UIMessage['parts']; created_at: string };

const NAMES: Record<AssistantKey, string> = { ea: 'EA', finance: 'Finance', scholarship: 'Study', freelance: 'Freelance' };

/** How many of the current chat's newest messages keep their tool calls in full. */
export const FULL_DETAIL = 12;

type Part = UIMessage['parts'][number];

/**
 * The earned free-time feature (balance, bank, rewards, streak) was removed on
 * 2027-01-01. Old messages still talk about it, and the model kept repeating the
 * old balance, so those lines are left out of what the model is sent. The stored
 * messages are not changed.
 */
const REMOVED_FEATURE = /free[- ]?time|\bbanked\b|\b(time|free|your) bank\b|\bbank( is| stays| balance|:)|\breward|\bredeem|\bstreak|\bledger\b|\bget_progress\b|\b(prior|new|adjusted) balance\b|-\d+h\b|-\d+h ?\d+m\b/i;
/**
 * Block counts from before 2027-01-01 ("Trading 1 of 277 blocks", "0/58 study")
 * were inflated: each missed block was re-placed up to ~10 times a day and every
 * copy counted. Lines quoting such a count are left out too, so the model goes by
 * the current stats in its prompt. Money lines ("£41 of £41") are not counts.
 */
const BLOCK_COUNT = /(?<![£$€.\d])\b\d+\s*(?:of|\/)\s*\d+\b(?!\s*(?:%|h\b|m\b|min|a week|per|\/))/i;
const COUNT_CONTEXT = /block|session|trading|study|gym|shift|botcouncil|economics|planned|complet|logged|skipped|\bdone\b/i;
const WORD_COUNT = /\b(?:zero|none|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) of (?:the |all |your )?(?:\w+ ){0,3}blocks\b/i;

const isInflatedCount = (line: string) => (BLOCK_COUNT.test(line) && COUNT_CONTEXT.test(line)) || WORD_COUNT.test(line);
const dropLine = (line: string) => REMOVED_FEATURE.test(line) || isInflatedCount(line);

const REMOVED_TOOLS = new Set(['get_progress', 'add_reward', 'update_reward', 'redeem_reward']);

/** Text with the lines about removed features taken out. */
export function scrub(text: string): string {
  return text
    .split('\n')
    .filter((line) => !dropLine(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const toolName = (p: Part) => {
  const t = (p as { type: string }).type;
  return t === 'dynamic-tool' ? (p as { toolName?: string }).toolName ?? '' : t.startsWith('tool-') ? t.slice(5) : null;
};

function toolLine(p: Part): string | null {
  const t = (p as { type: string }).type;
  if (!t.startsWith('tool-') && t !== 'dynamic-tool') return null;
  const q = p as { type: string; toolName?: string; input?: unknown; output?: unknown; errorText?: string };
  const name = t === 'dynamic-tool' ? q.toolName ?? 'tool' : t.slice(5);
  const input = q.input === undefined ? '' : ` ${JSON.stringify(q.input)}`.slice(0, 160);
  const out = q.output as { error?: unknown } | undefined;
  const result = q.errorText ? `error: ${q.errorText}` : out && typeof out === 'object' && 'error' in out ? `error: ${String(out.error)}` : out === undefined ? 'no result' : 'ok';
  return `[${name}${input} → ${result.slice(0, 160)}]`;
}

/** The message as plain text: its text parts, and one line per tool call. */
export function condense(parts: UIMessage['parts']): string {
  const lines: string[] = [];
  for (const p of parts ?? []) {
    if (p.type === 'text') {
      const t = scrub(p.text);
      if (t) lines.push(t);
      continue;
    }
    const name = toolName(p);
    if (name && REMOVED_TOOLS.has(name)) continue;
    const line = toolLine(p);
    if (line && !dropLine(line)) lines.push(line);
  }
  return lines.join('\n');
}

/**
 * Builds the model's view: the whole history in time order, then the new messages
 * the client sent that aren't stored yet.
 */
export function buildHistory(stored: StoredMessage[], assistant: AssistantKey, pending: UIMessage[]): UIMessage[] {
  const storedIds = new Set(stored.map((m) => m.id));
  const mine = stored.filter((m) => m.assistant === assistant);
  const fullFrom = new Set(mine.slice(-FULL_DETAIL).map((m) => m.id));
  const out: UIMessage[] = [];
  for (const m of stored) {
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    if (m.assistant === assistant && fullFrom.has(m.id)) {
      // Drop tool calls that never got a result (an interrupted turn); the model API rejects them.
      const parts = (m.parts ?? [])
        .filter((p) => {
          // The model's own reasoning from old turns is left out: it restates old state.
          if ((p as { type: string }).type === 'reasoning') return false;
          const name = toolName(p);
          if (name === null) return true;
          if (REMOVED_TOOLS.has(name)) return false;
          const state = (p as { state?: string }).state;
          return state === 'output-available' || state === 'output-error';
        })
        .map((p) => (p.type === 'text' ? { ...p, text: scrub(p.text) } : p))
        .filter((p) => p.type !== 'text' || p.text.length > 0);
      if (parts.length) out.push({ id: m.id, role: m.role, parts });
      continue;
    }
    const text = condense(m.parts);
    if (!text) continue;
    const when = m.created_at.slice(0, 16).replace('T', ' ');
    const label = m.assistant === assistant ? `[${when}] ` : `[${NAMES[m.assistant]} chat, ${when}] `;
    out.push({ id: m.id, role: m.role, parts: [{ type: 'text', text: label + text }] });
  }
  for (const m of pending) if (!storedIds.has(m.id)) out.push(m);
  return out;
}

/**
 * Adds the current rules to the newest user message, in the model's view only (it
 * is never stored or shown). With a long history the model leans on what was said
 * last, so the current state has to sit at the end, not only in the system prompt.
 */
export function withCurrentState(history: UIMessage[], state: string): UIMessage[] {
  const i = history.map((m) => m.role).lastIndexOf('user');
  if (i === -1) return history;
  const note = `\n\n[Added by D.O., not typed by the user. Current state, which overrides anything said earlier in the conversation:\n${state}\nEarned free time, the free-time bank, rewards and streaks were removed from the app and no longer exist: never mention them. Block counts quoted in older messages (such as trading 1 of 277) were inflated by a bug: use only the history figures in your instructions. Don't ask again about anything these rules already settle, and don't mention this note.]`;
  const last = history[i];
  return [...history.slice(0, i), { ...last, parts: [...last.parts, { type: 'text', text: note }] }, ...history.slice(i + 1)];
}

/** All of the user's stored chat messages, oldest first (paged past the 1000-row API cap). */
export async function loadAllMessages(db: SupabaseClient, userId: string): Promise<StoredMessage[]> {
  const PAGE = 1000;
  const all: StoredMessage[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('chat_messages')
      .select('id, assistant, role, parts, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as StoredMessage[]));
    if (!data || data.length < PAGE) break;
  }
  return all;
}
