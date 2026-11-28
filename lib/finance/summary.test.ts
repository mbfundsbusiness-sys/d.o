import { describe, expect, it } from 'vitest';
import { monthEarnings, monthlyEquivalent, shiftPay } from '@/lib/finance/summary';
import type { WorkShift } from '@/lib/supabase/types';

const s = (over: Partial<WorkShift>): WorkShift => ({
  id: 'x', user_id: 'u', shift_date: '2026-10-28', start_time: '07:00', end_time: '15:00', title: 'Work', note: null,
  actual_start: null, actual_end: null, drops: null, rate_per_drop: null, day_rate: 125, created_at: '', updated_at: '', ...over,
});

describe('work pay', () => {
  it('pays the day rate stored on the shift; old DPD shifts keep per-drop pay', () => {
    expect(shiftPay(s({})).pay).toBe(125);
    expect(shiftPay(s({ day_rate: 140 })).pay).toBe(140);
    expect(shiftPay(s({ day_rate: null, drops: 100 })).pay).toBeNull();
    expect(shiftPay(s({ day_rate: null, drops: 100, rate_per_drop: 1.5 })).pay).toBe(150);
    expect(shiftPay(s({ actual_start: '07:30', actual_end: '15:30' })).hours).toBe(8);
  });

  it('totals the days worked so far this month with the tax set-aside', () => {
    const shifts = [s({}), s({ id: 'y', shift_date: '2026-10-29' }), s({ id: 'z', shift_date: '2026-09-30' }), s({ id: 'f', shift_date: '2026-10-31' })];
    const m = monthEarnings('2026-10', shifts, '2026-10-30', 20);
    expect(m).toMatchObject({ daysWorked: 2, earned: 250, taxSetAside: 50, afterTax: 200, unpricedDays: 0 });
    expect(monthEarnings('2026-10', [s({ day_rate: null, drops: 100 })], '2026-10-30', 20)).toMatchObject({ earned: 0, unpricedDays: 1 });
  });

  it('converts bill cadences to monthly', () => {
    expect(monthlyEquivalent({ amount: 12, cadence: 'weekly' })).toBe(52);
    expect(monthlyEquivalent({ amount: 120, cadence: 'yearly' })).toBe(10);
  });
});
