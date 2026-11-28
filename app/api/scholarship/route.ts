import { requireUser, unauthorized } from '@/lib/server/auth';
import { scholarshipSummary } from '@/lib/server/scholarship';
import { loadRules } from '@/lib/server/data';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if (!auth) return unauthorized();
  return Response.json({ summary: await scholarshipSummary(auth.db, auth.userId, await loadRules(auth.db, auth.userId)) });
}
