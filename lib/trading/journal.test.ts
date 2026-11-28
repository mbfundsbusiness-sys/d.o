import { describe, expect, it } from 'vitest';
import { describeReport, journalReport, MIN_SAMPLE, stats, type Trade } from '@/lib/trading/journal';

const t = (over: Partial<Trade>): Trade => ({
  id: Math.random().toString(36), trade_date: '2026-11-30', market: 'futures', instrument: 'NQ', account: 'FTMO 100k', direction: 'long',
  entry_time: null, exit_time: null, result_r: 1, result_gbp: 100, setup: 'Breaker', rules_followed: true, note: null, ...over,
});

describe('trade journal', () => {
  it('works out win rate, average R and rules followed, ignoring open trades for R', () => {
    const s = stats([t({ result_r: 2 }), t({ result_r: -1, result_gbp: -50, rules_followed: false }), t({ result_r: null, result_gbp: null })]);
    expect(s).toMatchObject({ trades: 3, closed: 2, wins: 1, winRate: 50, avgR: 0.5, totalR: 1, totalGbp: 50, rulesPct: 67, days: 1, enough: false });
  });

  it('groups by Universal and Personal Day of the trade date', () => {
    // 2026-11-30: 2+0+2+6+1+1+3+0 = 15 -> UD 6. Born 2004-10-22: PY 6, PM 8, PD 8+3+0 = 11 -> 2.
    const r = journalReport([t({}), t({ trade_date: '2026-12-01', result_r: -1 })], '2004-10-22');
    expect(r.byUniversalDay.map((g) => g.key)).toEqual(['5', '6']); // 2026-12-01: 14 -> 5
    expect(r.byPersonalDay?.find((g) => g.key === '2')?.stats.closed).toBe(1);
    expect(journalReport([t({})], null).byPersonalDay).toBeNull();
  });

  it('flags small samples and says so in the report', () => {
    const few = journalReport([t({})], null);
    expect(few.overall.enough).toBe(false);
    expect(describeReport(few)).toMatch(/too few trades/);
    const many = stats(Array.from({ length: MIN_SAMPLE }, () => t({})));
    expect(many.enough).toBe(true);
  });

  it('separates trades where rules were followed from where they were broken', () => {
    const r = journalReport([t({}), t({ rules_followed: false, result_r: -2 }), t({ rules_followed: null })], null);
    expect(r.rulesFollowed.map((g) => [g.key, g.stats.trades])).toEqual(expect.arrayContaining([['followed', 1], ['broken', 1]]));
    expect(describeReport(journalReport([], null))).toBe('No trades logged yet.');
  });
});
