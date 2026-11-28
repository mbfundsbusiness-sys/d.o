import { requireUser, unauthorized } from '@/lib/server/auth';
import { botCouncilStatus } from '@/lib/server/botcouncil';
import { listNotes, withImageLinks } from '@/lib/server/notes';
import { loadRules } from '@/lib/server/data';
import { loadTrades } from '@/lib/server/journal';
import { journalReport } from '@/lib/trading/journal';
import { dayNumbers } from '@/lib/numerology';
import { addDaysISO, londonNow } from '@/lib/utils/dates';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if (!auth) return unauthorized();
  const today = londonNow().dateISO;
  const [notes, botcouncil, rules, trades] = await Promise.all([
    listNotes(auth.db, auth.userId),
    botCouncilStatus(),
    loadRules(auth.db, auth.userId),
    loadTrades(auth.db, auth.userId),
  ]);
  const birth = rules.profile.birth_date;
  return Response.json({
    notes: await withImageLinks(auth.db, notes),
    botcouncil,
    journal: {
      recent: trades.slice(0, 6),
      month: journalReport(trades.filter((t) => t.trade_date >= addDaysISO(today, -29)), birth).overall,
      all: journalReport(trades, birth),
      numbers: dayNumbers(today, birth),
    },
  });
}
