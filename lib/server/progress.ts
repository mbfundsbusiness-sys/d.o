import type { SupabaseClient } from '@supabase/supabase-js';
import type { Rules } from '@/lib/rules';
import { LEARN_DAYS, learnPatterns, type HistoryRow, type Patterns } from '@/lib/schedule/learn';
import { addDaysISO, londonNow } from '@/lib/utils/dates';

// What the last few weeks of plan history say about when things get done.
// (The earned free-time ledger and rewards were removed on 2027-01-01; their
// tables are left in the database untouched.)

export type Progress = { patterns: Patterns };

export async function loadProgress(db: SupabaseClient, userId: string, _rules: Rules): Promise<Progress> {
  const now = londonNow();
  const since = addDaysISO(now.dateISO, -LEARN_DAYS);
  const [plan, shifts] = await Promise.all([
    db.from('plan_items').select('plan_date, start_time, end_time, kind, status').eq('user_id', userId).gte('plan_date', since).lte('plan_date', now.dateISO).limit(5000),
    db.from('work_shifts').select('shift_date').eq('user_id', userId).gte('shift_date', since).lte('shift_date', now.dateISO),
  ]);
  // Before 2027-01-01 a missed block was re-placed and missed again up to ~10 times a
  // day; count at most one missed block per kind per day so those copies don't skew the picture.
  const seen = new Set<string>();
  const rows = ((plan.data ?? []) as HistoryRow[]).filter((r) => {
    if (r.status !== 'skipped') return true;
    const key = `${r.plan_date}|${r.kind}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const shiftDates = new Set((shifts.data ?? []).map((s: { shift_date: string }) => s.shift_date));
  return { patterns: learnPatterns(rows, shiftDates, now.dateISO, now.minutesOfDay) };
}
