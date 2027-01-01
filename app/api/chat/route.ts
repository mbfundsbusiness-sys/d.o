import { convertToModelMessages, generateId, stepCountIs, streamText, type UIMessage } from 'ai';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildAssistant, isAssistantKey } from '@/lib/assistants';
import { gatewayFallback, model } from '@/lib/ai/models';
import { requireUser, unauthorized } from '@/lib/server/auth';
import type { AssistantKey } from '@/lib/supabase/types';
import { buildHistory, loadAllMessages, withCurrentState } from '@/lib/server/history';
import { loadRules } from '@/lib/server/data';
import { describeRules } from '@/lib/rules';

export const runtime = 'nodejs';
export const maxDuration = 60;


export async function GET(req: Request) {
  const auth = await requireUser(req);
  if (!auth) return unauthorized();
  const assistant = new URL(req.url).searchParams.get('assistant');
  if (!isAssistantKey(assistant)) return Response.json({ error: 'unknown assistant' }, { status: 400 });
  const { data, error } = await auth.db
    .from('chat_messages')
    .select('id, role, parts, created_at')
    .eq('user_id', auth.userId)
    .eq('assistant', assistant)
    .order('created_at', { ascending: false })
    .limit(80);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const messages = (data ?? []).reverse().map(({ id, role, parts }) => ({ id, role, parts })) as UIMessage[];
  return Response.json({ messages });
}

async function save(db: SupabaseClient, userId: string, assistant: AssistantKey, messages: UIMessage[]) {
  const base = Date.now() - messages.length;
  // ignoreDuplicates keeps the original timestamps of messages saved on earlier turns.
  await db.from('chat_messages').upsert(
    messages.map((m, i) => ({
      id: m.id,
      user_id: userId,
      assistant,
      role: m.role,
      parts: m.parts,
      created_at: new Date(base + i).toISOString(),
    })),
    { onConflict: 'id', ignoreDuplicates: true }
  );
}

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (!auth) return unauthorized();
  const { messages, assistant } = (await req.json()) as { messages?: UIMessage[]; assistant?: string };
  if (!isAssistantKey(assistant) || !Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: 'assistant and messages required' }, { status: 400 });
  }

  // Full context: the whole stored history from every assistant (see lib/server/history.ts).
  const [{ system, tools }, stored, rules] = await Promise.all([
    buildAssistant(assistant, auth.db, auth.userId),
    loadAllMessages(auth.db, auth.userId),
    loadRules(auth.db, auth.userId),
  ]);
  const history = withCurrentState(buildHistory(stored, assistant, messages), `Rules:\n${describeRules(rules)}`);

  const result = streamText({
    model: model('fast'),
    providerOptions: gatewayFallback('fast'),
    system,
    messages: convertToModelMessages(history),
    tools,
    stopWhen: stepCountIs(8),
  });

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    generateMessageId: generateId,
    onFinish: async ({ messages: all }) => {
      // Only the newest user message and the reply are new; older ones were saved already.
      await save(auth.db, auth.userId, assistant, all.slice(-2));
    },
    onError: (e) => {
      console.error('chat error', e);
      return 'The assistant hit an error. Try again in a moment.';
    },
  });
}
