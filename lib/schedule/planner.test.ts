import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, type Rules } from '@/lib/rules';
import { assembleDay, describeDay, freeGaps, wakeFor } from '@/lib/schedule/day';
import { planDay } from '@/lib/schedule/planner';
import type { PlanItem, ScheduleBlock, TodoItem, WorkShift } from '@/lib/supabase/types';

const block = (label: string, day: number, start: string, end: string, activity_type: ScheduleBlock['activity_type'] = 'custom'): ScheduleBlock => ({
  id: `${label}-${day}`, user_id: 'u', day_of_week: day, activity_type, start_time: start, end_time: end, label,
  source: 'manual', commitment_id: null, archived_at: null, archived_reason: null, created_at: '', updated_at: '',
});
const shift = (date: string, start: string, end: string): WorkShift => ({
  id: 's1', user_id: 'u', shift_date: date, start_time: start, end_time: end, title: 'DPD', note: null,
  actual_start: null, actual_end: null, day_rate: 125, drops: null, rate_per_drop: null, created_at: '', updated_at: '',
});
const todo = (over: Partial<TodoItem>): TodoItem => ({
  id: 't1', user_id: 'u', title: 'Lab report', notes: null, due_at: null, completed: false, completed_at: null,
  category: 'study', priority: 3, estimate_min: 120, module_key: null, created_at: '', ...over,
});

const THU = '2026-10-29'; // Thursday: three lectures
const TUE = '2026-10-27';
const blocks = [
  block('Wake time', 4, '09:00', '09:15'),
  block('Wake time', 2, '09:00', '09:15'),
  block('Uni Lecture: Electronic Circuits', 4, '09:30', '11:00'),
  block('Uni Lecture: Mathematics', 4, '12:00', '13:30'),
  block('Uni Lecture: Engineering Science', 4, '14:00', '17:00'),
  block('Dhuhr', 2, '12:45', '13:00', 'prayer'),
];

/** Every category switched on (the rules before the trading focus), to exercise the planner fully. */
const FULL: Rules = {
  ...DEFAULT_RULES,
  rest_days: [],
  targets: { study_min: 120, economics_min: 60, trading_min: 180, trading_review_min: 60, botcouncil_min: 60, gym_min: 45, language_min: 30 },
  gym_sessions_per_week: 3,
  priorities: ['trading', 'study', 'botcouncil', 'gym', 'language'],
};

function day(date: string, rules: Rules = FULL, extra: Partial<Parameters<typeof assembleDay>[0]> = {}) {
  return assembleDay({ date, blocks, settings: null, shifts: [], prayerTimes: {}, plan: [], todos: [], ...extra }, rules);
}

describe('wake', () => {
  it('moves earlier for an early lecture, never later', () => {
    expect(wakeFor(DEFAULT_RULES, [9 * 60 + 30], [])).toBe(7 * 60 + 30);
    expect(wakeFor(DEFAULT_RULES, [14 * 60], [])).toBe(9 * 60);
    expect(day(THU).wake).toBe('07:30');
  });
  it('follows a changed rule', () => {
    const rules = { ...DEFAULT_RULES, wake: { ...DEFAULT_RULES.wake, shift_lead_min: 90 } };
    expect(day(TUE, rules, { shifts: [shift(TUE, '07:00', '15:00')] }).wake).toBe('05:30');
  });
});

describe('planner', () => {
  it('never overlaps fixed blocks and stops at wind-down', () => {
    const d = day(THU);
    const { items } = planDay({ day: d, rules: FULL, todos: [], gymSessionsThisWeek: 0 });
    const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
    for (const it of items) {
      for (const f of d.fixed.filter((x) => x.kind !== 'wake')) {
        expect(toMin(it.start) < f.endMin && toMin(it.end) > f.startMin).toBe(false);
      }
      expect(toMin(it.end)).toBeLessThanOrEqual(22 * 60 + 30);
    }
  });

  it('plans a study goal with its track in the title', () => {
    const { items } = planDay({ day: day(TUE), rules: FULL, todos: [todo({ title: 'Life Path notes', module_key: 'numerology' })], gymSessionsThisWeek: 0 });
    expect(items.find((i) => i.todo_id === 't1')).toMatchObject({ kind: 'study', title: 'Numerology: Life Path notes', module_key: 'numerology' });
    expect(items.map((i) => i.kind)).toEqual(expect.arrayContaining(['trading', 'botcouncil', 'gym']));
  });

  it('puts trading first when the day is short', () => {
    const rules: Rules = { ...FULL, wind_down: '13:00' };
    const { items, unplaced } = planDay({ day: day(TUE, rules), rules, todos: [todo({})], gymSessionsThisWeek: 0 });
    expect(items.filter((i) => i.kind === 'trading').length).toBeGreaterThan(0);
    expect(unplaced.map((u) => u.title)).toContain('Lab report');
  });

  it('gives economics its hour and shares the rest of the study time', () => {
    const study = [
      { key: 'economics' as const, short: 'Economics, Central banks', nextDue: null, recentMin: 300 },
      { key: 'numerology' as const, short: 'Numerology, Your Life Path (11)', nextDue: null, recentMin: 0 },
      { key: 'money' as const, short: 'Money', nextDue: null, recentMin: 120 },
    ];
    const { items } = planDay({ day: day(TUE), rules: FULL, todos: [], gymSessionsThisWeek: 0, study });
    const blocks = items.filter((i) => i.kind === 'study');
    const mins = (b: { start: string; end: string }) => Number(b.end.slice(0, 2)) * 60 + Number(b.end.slice(3)) - Number(b.start.slice(0, 2)) * 60 - Number(b.start.slice(3));
    expect(blocks.filter((b) => b.module_key === 'economics').reduce((t, b) => t + mins(b), 0)).toBe(60);
    expect(blocks.find((b) => b.module_key === 'numerology')?.title).toBe('Study: Numerology, Your Life Path (11)');
    expect(blocks.reduce((t, b) => t + mins(b), 0)).toBe(FULL.targets.study_min);
  });

  it('reports what does not fit instead of dropping it silently', () => {
    const rules: Rules = { ...FULL, wind_down: '12:00' };
    const { unplaced } = planDay({ day: day(TUE, rules), rules, todos: [], gymSessionsThisWeek: 0 });
    expect(unplaced.length).toBeGreaterThan(0);
  });

  it('plans no flexible work on a rest day', () => {
    const rules: Rules = { ...FULL, rest_days: [2] };
    const { items } = planDay({ day: day(TUE, rules), rules, todos: [todo({})], gymSessionsThisWeek: 0 });
    expect(items).toEqual([]);
  });

  it('skips gym once the weekly target is met; off market days trading is a shorter review', () => {
    const sun = '2026-11-01';
    const { items } = planDay({ day: day(sun), rules: FULL, todos: [], gymSessionsThisWeek: 3 });
    expect(items.some((i) => i.kind === 'gym')).toBe(false);
    const review = items.filter((i) => i.kind === 'trading');
    expect(review.map((i) => i.title)).toEqual(['Trading review and backtesting']);
  });

  it('lets plan blocks overlap the five daily prayers', () => {
    const d = day(TUE);
    expect(d.fixed.some((f) => f.kind === 'prayer')).toBe(true);
    const gaps = freeGaps(d, FULL);
    expect(gaps.some((g) => g.start <= 12 * 60 + 45 && g.end >= 13 * 60)).toBe(true); // Dhuhr 12:45-13:00 stays free time
  });

  it('works around a shift', () => {
    const d = day(TUE, FULL, { shifts: [shift(TUE, '07:00', '15:00')] });
    const gaps = freeGaps(d, FULL);
    expect(gaps.every((g) => g.start >= 15 * 60 || g.end <= 7 * 60)).toBe(true);
  });

  it('re-plans work whose block was missed', () => {
    const missed = { id: 'm', user_id: 'u', plan_date: TUE, start_time: '10:00', end_time: '11:00', title: 'BotCouncil', kind: 'botcouncil' as const,
      status: 'planned' as const, source: 'ea' as const, todo_id: null, module_key: null, note: null, done_at: null, created_at: '', updated_at: '' };
    const d = day(TUE, FULL, { plan: [missed] });
    const later = planDay({ day: d, rules: FULL, todos: [], gymSessionsThisWeek: 0, fromMin: 12 * 60 });
    expect(later.items.some((i) => i.kind === 'botcouncil')).toBe(true);
    const before = planDay({ day: d, rules: FULL, todos: [], gymSessionsThisWeek: 0, fromMin: 9 * 60 });
    expect(before.items.some((i) => i.kind === 'botcouncil')).toBe(false);
  });

  const item = (over: Partial<PlanItem>): PlanItem => ({
    id: 'x', user_id: 'u', plan_date: TUE, start_time: '10:00', end_time: '11:00', title: 'Study', kind: 'study',
    status: 'planned', source: 'ea', todo_id: null, module_key: null, note: null, done_at: null, created_at: '', updated_at: '', ...over,
  });

  it('places no block in a category whose target is 0', () => {
    const rules: Rules = { ...FULL, targets: { ...FULL.targets, study_min: 0, economics_min: 0, botcouncil_min: 0, language_min: 0 } };
    const { items } = planDay({ day: day(TUE, rules), rules, todos: [], gymSessionsThisWeek: 0 });
    expect(items.map((i) => i.kind).sort()).toEqual(['gym', 'trading']);
  });

  it('with the default rules plans trading, gym and BotCouncil on weekdays and nothing at weekends', () => {
    const { items } = planDay({ day: day(TUE, DEFAULT_RULES), rules: DEFAULT_RULES, todos: [], gymSessionsThisWeek: 0 });
    expect(new Set(items.map((i) => i.kind))).toEqual(new Set(['trading', 'gym', 'botcouncil']));
    const sat = '2026-10-31';
    expect(planDay({ day: day(sat, DEFAULT_RULES), rules: DEFAULT_RULES, todos: [], gymSessionsThisWeek: 0 }).items).toEqual([]);
  });

  it('does not put back a kind the user removed today', () => {
    const d = day(TUE, FULL, { plan: [item({ kind: 'trading', title: 'Trading', status: 'dropped', start_time: '12:00', end_time: '15:00' })] });
    const { items } = planDay({ day: d, rules: FULL, todos: [], gymSessionsThisWeek: 0 });
    expect(items.some((i) => i.kind === 'trading')).toBe(false);
  });

  it('re-places a missed block once, not again after a second miss', () => {
    const once = day(TUE, FULL, { plan: [item({ kind: 'trading', title: 'Trading', status: 'skipped', start_time: '09:30', end_time: '12:30' })] });
    expect(planDay({ day: once, rules: FULL, todos: [], gymSessionsThisWeek: 0, fromMin: 13 * 60 }).items.some((i) => i.kind === 'trading')).toBe(true);
    const twice = day(TUE, FULL, {
      plan: [
        item({ id: 'a', kind: 'trading', title: 'Trading', status: 'skipped', start_time: '09:30', end_time: '12:30' }),
        item({ id: 'b', kind: 'trading', title: 'Trading', status: 'skipped', start_time: '13:00', end_time: '16:00' }),
      ],
    });
    expect(planDay({ day: twice, rules: FULL, todos: [], gymSessionsThisWeek: 0, fromMin: 17 * 60 }).items.some((i) => i.kind === 'trading')).toBe(false);
  });
});

describe('describeDay', () => {
  const item = (over: Partial<PlanItem>): PlanItem => ({
    id: 'x', user_id: 'u', plan_date: TUE, start_time: '10:00', end_time: '11:00', title: 'Study', kind: 'study',
    status: 'planned', source: 'ea', todo_id: null, module_key: null, note: null, done_at: null, created_at: '', updated_at: '', ...over,
  });
  it('lists removed blocks under their own heading, not as planned', () => {
    const d = day(TUE, FULL, {
      plan: [
        item({ kind: 'trading', title: 'Trading', status: 'dropped', start_time: '09:30', end_time: '12:30' }),
        item({ kind: 'gym', title: 'Gym', status: 'planned', start_time: '14:10', end_time: '15:40' }),
      ],
    });
    const text = describeDay(d);
    const [planPart, removedPart] = text.split('Removed from the plan');
    expect(planPart).toContain('[ ] 14:10-15:40 Gym');
    expect(planPart).not.toContain('Trading');
    expect(removedPart).toContain('09:30-12:30 Trading (trading)');
  });

  it('says nothing is lined up when every block was removed', () => {
    const d = day(TUE, FULL, { plan: [item({ kind: 'trading', title: 'Trading', status: 'dropped', start_time: '09:30', end_time: '12:30' })] });
    expect(describeDay(d)).toContain('Plan: nothing lined up.');
  });
});
