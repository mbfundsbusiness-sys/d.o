import type { Bill, PotItem, WishlistItem, WorkShift } from '@/lib/supabase/types';
import { potStats, type PotStats } from '@/lib/finance/pots';
import { minutesOfDay } from '@/lib/utils/dates';

// Work is self-employed on a flat day rate, stored on each shift when it is added
// (so a rate change never rewrites past pay). Old DPD shifts were paid per parcel and
// keep their drops. Only tax/NI is set aside.

export type ShiftPay = {
  id: string;
  date: string;
  /** Legacy DPD shifts only. */
  drops: number | null;
  /** null when the shift has no rate (an old DPD shift whose per-drop rate was never known). */
  pay: number | null;
  hours: number | null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function shiftPay(s: WorkShift): ShiftPay {
  const start = s.actual_start ?? s.start_time;
  const end = s.actual_end ?? s.end_time;
  const mins = start && end ? minutesOfDay(end) - minutesOfDay(start) : null;
  const pay =
    s.day_rate != null ? round2(Number(s.day_rate))
    : s.drops != null && s.rate_per_drop != null ? round2(s.drops * Number(s.rate_per_drop))
    : null;
  return { id: s.id, date: s.shift_date, drops: s.drops, pay, hours: mins != null && mins > 0 ? round2(mins / 60) : null };
}

export function monthlyEquivalent(b: Pick<Bill, 'amount' | 'cadence'>): number {
  const a = Number(b.amount);
  if (b.cadence === 'weekly') return round2((a * 52) / 12);
  if (b.cadence === 'yearly') return round2(a / 12);
  return round2(a);
}

export type MonthEarnings = {
  month: string; // YYYY-MM
  /** Work days in the month up to today. */
  daysWorked: number;
  /** Of those, days with no rate, so not counted in `earned`. */
  unpricedDays: number;
  earned: number;
  taxSetAside: number;
  afterTax: number;
  perHour: number | null;
};

/** Earnings for the work days in one calendar month that have happened (dated today or earlier). */
export function monthEarnings(month: string, shifts: WorkShift[], today: string, taxPct: number): MonthEarnings {
  const lines = shifts.filter((s) => s.shift_date.startsWith(month) && s.shift_date <= today).map(shiftPay);
  const priced = lines.filter((l) => l.pay != null);
  const earned = round2(priced.reduce((t, l) => t + (l.pay ?? 0), 0));
  const pricedHours = priced.reduce((t, l) => t + (l.hours ?? 0), 0);
  const taxSetAside = round2((earned * taxPct) / 100);
  return {
    month,
    daysWorked: lines.length,
    unpricedDays: lines.length - priced.length,
    earned,
    taxSetAside,
    afterTax: round2(earned - taxSetAside),
    perHour: pricedHours > 0 ? round2(earned / pricedHours) : null,
  };
}

export type PotView = { id: string; title: string; priority: string; status: string; stats: PotStats; items: PotItem[] };

export function potViews(pots: WishlistItem[], items: PotItem[]): PotView[] {
  return pots.map((p) => ({
    id: p.id,
    title: p.title,
    priority: p.priority,
    status: p.status,
    stats: potStats(p, items),
    items: items.filter((i) => i.pot_id === p.id).sort((a, b) => a.sort - b.sort),
  }));
}
