import { personalDay, universalDay } from '@/lib/numerology';

// The trade journal's numbers. Results are in R (multiples of planned risk) so trades of
// different size compare; £ is totalled alongside. Grouping by the date's numerology
// numbers is how the user tests GG33 against their own trading: a group with fewer than
// MIN_SAMPLE closed trades is flagged as too small to mean anything.

export type Trade = {
  id: string;
  trade_date: string;
  market: 'futures' | 'forex' | 'indices' | 'crypto' | 'other';
  instrument: string;
  account: string | null;
  direction: 'long' | 'short';
  entry_time: string | null;
  exit_time: string | null;
  result_r: number | null;
  result_gbp: number | null;
  setup: string | null;
  rules_followed: boolean | null;
  note: string | null;
};

export const MIN_SAMPLE = 30;

export type Stats = {
  trades: number;
  /** Trades with an R result (closed). */
  closed: number;
  days: number;
  wins: number;
  winRate: number | null;
  avgR: number | null;
  totalR: number;
  totalGbp: number;
  /** % of trades with rules_followed recorded that followed the rules. */
  rulesPct: number | null;
  enough: boolean;
};

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

export function stats(trades: Trade[]): Stats {
  const closed = trades.filter((t) => t.result_r != null);
  const wins = closed.filter((t) => Number(t.result_r) > 0).length;
  const totalR = closed.reduce((s, t) => s + Number(t.result_r), 0);
  const judged = trades.filter((t) => t.rules_followed != null);
  return {
    trades: trades.length,
    closed: closed.length,
    days: new Set(trades.map((t) => t.trade_date)).size,
    wins,
    winRate: closed.length ? round((wins / closed.length) * 100, 0) : null,
    avgR: closed.length ? round(totalR / closed.length) : null,
    totalR: round(totalR),
    totalGbp: round(trades.reduce((s, t) => s + Number(t.result_gbp ?? 0), 0)),
    rulesPct: judged.length ? round((judged.filter((t) => t.rules_followed).length / judged.length) * 100, 0) : null,
    enough: closed.length >= MIN_SAMPLE,
  };
}

export type Group = { key: string; stats: Stats };

function groupBy(trades: Trade[], keyOf: (t: Trade) => string, order?: (a: string, b: string) => number): Group[] {
  const map = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = keyOf(t);
    map.set(k, [...(map.get(k) ?? []), t]);
  }
  return Array.from(map.entries())
    .map(([key, ts]) => ({ key, stats: stats(ts) }))
    .sort((a, b) => (order ? order(a.key, b.key) : b.stats.trades - a.stats.trades));
}

const numeric = (a: string, b: string) => Number(a) - Number(b);

export type JournalReport = {
  overall: Stats;
  rulesFollowed: Group[];
  byUniversalDay: Group[];
  /** Null without a birth date. */
  byPersonalDay: Group[] | null;
  byMarket: Group[];
  bySetup: Group[];
};

export function journalReport(trades: Trade[], birthISO: string | null): JournalReport {
  return {
    overall: stats(trades),
    rulesFollowed: groupBy(
      trades.filter((t) => t.rules_followed != null),
      (t) => (t.rules_followed ? 'followed' : 'broken')
    ),
    byUniversalDay: groupBy(trades, (t) => String(universalDay(t.trade_date)), numeric),
    byPersonalDay: birthISO ? groupBy(trades, (t) => String(personalDay(birthISO, t.trade_date)), numeric) : null,
    byMarket: groupBy(trades, (t) => t.market),
    bySetup: groupBy(trades.filter((t) => t.setup), (t) => t.setup!.trim().toLowerCase()).slice(0, 8),
  };
}

const line = (s: Stats) =>
  `${s.closed} closed of ${s.trades} over ${s.days} days, win rate ${s.winRate ?? 'n/a'}%, avg ${s.avgR ?? 'n/a'}R, total ${s.totalR}R / £${s.totalGbp}` +
  (s.rulesPct != null ? `, rules followed ${s.rulesPct}%` : '') +
  (s.enough ? '' : ` [too few trades to mean anything: needs ${MIN_SAMPLE}+]`);

export function describeReport(r: JournalReport): string {
  if (r.overall.trades === 0) return 'No trades logged yet.';
  const groups = (title: string, gs: Group[] | null, label = (k: string) => k) =>
    gs === null ? `${title}: birth date unknown.` : `${title}:\n${gs.map((g) => `  ${label(g.key)}: ${line(g.stats)}`).join('\n') || '  none'}`;
  return [
    `Overall: ${line(r.overall)}`,
    groups('Rules', r.rulesFollowed),
    groups('By Universal Day', r.byUniversalDay, (k) => `UD ${k}`),
    groups('By Personal Day', r.byPersonalDay, (k) => `PD ${k}`),
    groups('By market', r.byMarket),
    groups('By setup', r.bySetup),
  ].join('\n');
}
