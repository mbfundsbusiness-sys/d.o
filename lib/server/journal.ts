import type { SupabaseClient } from '@supabase/supabase-js';
import type { Trade } from '@/lib/trading/journal';

const COLS = 'id, trade_date, market, instrument, account, direction, entry_time, exit_time, result_r, result_gbp, setup, rules_followed, note';

/** Trades newest first, optionally from a date. numeric columns come back as strings, so they are converted. */
export async function loadTrades(db: SupabaseClient, userId: string, fromISO?: string, limit = 1000): Promise<Trade[]> {
  let q = db.from('trades').select(COLS).eq('user_id', userId).order('trade_date', { ascending: false }).order('entry_time', { ascending: false, nullsFirst: false }).limit(limit);
  if (fromISO) q = q.gte('trade_date', fromISO);
  const { data } = await q;
  return ((data ?? []) as Trade[]).map((t) => ({
    ...t,
    result_r: t.result_r == null ? null : Number(t.result_r),
    result_gbp: t.result_gbp == null ? null : Number(t.result_gbp),
    entry_time: t.entry_time?.slice(0, 5) ?? null,
    exit_time: t.exit_time?.slice(0, 5) ?? null,
  }));
}
