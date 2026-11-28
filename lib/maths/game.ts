// Mental maths sprint: a short timed round of questions that leans on the maths a trader
// does in their head (percentages, R multiples, position size, pips, expectancy) plus
// plain arithmetic. Difficulty runs 1-10: three right in a row steps up, a miss steps
// down, and the next round starts from where recent rounds ended.

export type Category = 'arithmetic' | 'percent' | 'trading';
export type Question = { prompt: string; answer: number; dp: number; category: Category; level: number };

export const SPRINT_SECONDS = 60;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 10;

/** Small seeded PRNG (mulberry32), so tests can replay a round. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;
const int = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: Rand, xs: T[]) => xs[Math.floor(r() * xs.length)];
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;
const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`;

function arithmetic(r: Rand, level: number): Omit<Question, 'category' | 'level'> {
  if (level <= 2) {
    const a = int(r, 12, 99), b = int(r, 11, 99);
    return r() < 0.5 ? { prompt: `${a} + ${b}`, answer: a + b, dp: 0 } : { prompt: `${Math.max(a, b)} − ${Math.min(a, b)}`, answer: Math.abs(a - b), dp: 0 };
  }
  if (level <= 4) {
    const a = int(r, 12, 99), b = int(r, 3, 9), c = int(r, 120, 999), d = int(r, 101, 899);
    return pick(r, [
      { prompt: `${a} × ${b}`, answer: a * b, dp: 0 },
      { prompt: `${c} + ${d}`, answer: c + d, dp: 0 },
      { prompt: `${c + d} − ${d}`, answer: c, dp: 0 },
    ]);
  }
  if (level <= 7) {
    const a = int(r, 12, 49), b = int(r, 12, 39), q = int(r, 6, 49), dv = int(r, 3, 15);
    return pick(r, [
      { prompt: `${a} × ${b}`, answer: a * b, dp: 0 },
      { prompt: `${q * dv} ÷ ${dv}`, answer: q, dp: 0 },
      { prompt: `${a}²`, answer: a * a, dp: 0 },
    ]);
  }
  const a = int(r, 120, 999), b = int(r, 6, 9), c = int(r, 1200, 9999), d = int(r, 1100, 8999), e = int(r, 41, 99), f = int(r, 21, 89);
  return pick(r, [
    { prompt: `${a} × ${b}`, answer: a * b, dp: 0 },
    { prompt: `${c} − ${d}`, answer: c - d, dp: 0 },
    { prompt: `${e} × ${f}`, answer: e * f, dp: 0 },
  ]);
}

function percent(r: Rand, level: number): Omit<Question, 'category' | 'level'> {
  if (level <= 3) {
    const p = pick(r, [10, 20, 25, 50]), y = int(r, 2, 40) * 20;
    return { prompt: `${p}% of ${y}`, answer: (p * y) / 100, dp: 0 };
  }
  if (level <= 6) {
    const p = int(r, 1, 19) * 5, y = int(r, 4, 80) * 20;
    return r() < 0.6
      ? { prompt: `${p}% of ${y}`, answer: round((p * y) / 100, 1), dp: 1 }
      : { prompt: `${y} up by ${p}%`, answer: round(y * (1 + p / 100), 1), dp: 1 };
  }
  const a = int(r, 20, 400) * 5, change = int(r, -40, 60);
  const b = round(a * (1 + change / 100), 0);
  return r() < 0.5
    ? { prompt: `% change from ${a} to ${b} (1 dp)`, answer: round(((b - a) / a) * 100, 1), dp: 1 }
    : { prompt: `${a} up 10%, then down 10%`, answer: round(a * 1.1 * 0.9, 1), dp: 1 };
}

function trading(r: Rand, level: number): Omit<Question, 'category' | 'level'> {
  const easy = level <= 3, mid = level <= 6;
  const risk = easy ? pick(r, [50, 100, 200, 250, 500]) : pick(r, [75, 120, 150, 300, 400, 600, 750, 1000]);
  const qs: Omit<Question, 'category' | 'level'>[] = [];

  // Profit from an R multiple.
  const rr = easy ? int(r, 1, 4) : mid ? int(r, 2, 9) / 2 : int(r, 5, 35) / 10;
  qs.push({ prompt: `Risk ${gbp(risk)}, trade closes at +${rr}R. Profit in £?`, answer: round(risk * rr, 2), dp: 2 });

  // Reward-to-risk from entry, stop and target.
  const entry = easy ? int(r, 10, 50) * 10 : int(r, 1000, 9000);
  const stopDist = easy ? int(r, 1, 5) * 5 : int(r, 4, 40);
  const mult = easy ? int(r, 1, 4) : int(r, 3, 12) / 2;
  const long = r() < 0.5;
  const stop = long ? entry - stopDist : entry + stopDist;
  const target = round(long ? entry + stopDist * mult : entry - stopDist * mult, 2);
  qs.push({ prompt: `${long ? 'Long' : 'Short'} at ${entry}, stop ${stop}, target ${target}. R multiple?`, answer: mult, dp: 1 });

  // Position size: £ per point for a given stop.
  const pts = easy ? pick(r, [5, 10, 20, 25, 50]) : int(r, 6, 60);
  qs.push({ prompt: `Risk ${gbp(risk)} on a ${pts}-point stop. £ per point? (2 dp)`, answer: round(risk / pts, 2), dp: 2 });

  if (!easy) {
    // FX pips.
    const base = int(r, 10500, 13500) / 10000;
    const pips = int(r, 8, 85);
    qs.push({ prompt: `EURUSD entry ${base.toFixed(4)}, stop ${(base - pips / 10000).toFixed(4)}. Stop in pips?`, answer: pips, dp: 0 });
    // Prop-firm limits.
    const acct = pick(r, [10_000, 25_000, 50_000, 100_000, 200_000]);
    const dd = pick(r, [3, 4, 5, 6, 8, 10]);
    qs.push({ prompt: `${gbp(acct)} account, ${dd}% max loss. How much can you lose in £?`, answer: (acct * dd) / 100, dp: 0 });
  }
  if (!mid) {
    // Expectancy per trade.
    const wr = int(r, 3, 7) * 10, avgWin = int(r, 10, 35) / 10;
    qs.push({ prompt: `Win rate ${wr}%, avg win ${avgWin}R, avg loss 1R. Expectancy in R? (2 dp)`, answer: round((wr / 100) * avgWin - (1 - wr / 100), 2), dp: 2 });
    // Recovering a drawdown.
    const down = pick(r, [10, 20, 25, 40, 50]);
    qs.push({ prompt: `Down ${down}%. % gain needed to get back to even? (1 dp)`, answer: round((100 / (100 - down) - 1) * 100, 1), dp: 1 });
  }
  return pick(r, qs);
}

const MIX: Category[] = ['trading', 'trading', 'percent', 'percent', 'arithmetic', 'arithmetic', 'trading'];

export function nextQuestion(r: Rand, level: number, category?: Category): Question {
  const lv = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(level)));
  const cat = category ?? pick(r, MIX);
  const q = cat === 'arithmetic' ? arithmetic(r, lv) : cat === 'percent' ? percent(r, lv) : trading(r, lv);
  return { ...q, category: cat, level: lv };
}

/** Accepts commas, a leading £ and a trailing % or R; right within the question's rounding. */
export function isCorrect(q: Question, input: string): boolean {
  const n = Number(input.replace(/[£,%rR\s]/g, '').replace(/^\+/, ''));
  if (!Number.isFinite(n) || input.trim() === '') return false;
  return Math.abs(n - q.answer) <= 0.5 * 10 ** -q.dp + 1e-9;
}

/** Level after an answer: up after three right in a row, down after a miss. */
export function adjust(level: number, streak: number, correct: boolean): { level: number; streak: number } {
  if (!correct) return { level: Math.max(MIN_LEVEL, level - 1), streak: 0 };
  const s = streak + 1;
  return s >= 3 ? { level: Math.min(MAX_LEVEL, level + 1), streak: 0 } : { level, streak: s };
}

/** Points for a right answer: harder questions are worth more. */
export const points = (q: Question) => q.level;

export type Session = { played_on: string; score: number; correct: number; attempts: number; end_level: number };

/** Where the next round starts: the average end level of the last few rounds, a step back so it warms up. */
export function startLevel(recent: Session[]): number {
  if (recent.length === 0) return 2;
  const last = recent.slice(0, 5);
  return Math.max(MIN_LEVEL, Math.round(last.reduce((t, s) => t + s.end_level, 0) / last.length) - 1);
}

/** Days in a row (ending today or yesterday) with at least one round played. */
export function playStreak(sessions: Session[], today: string): number {
  const days = new Set(sessions.map((s) => s.played_on));
  const back = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
  let start = days.has(today) ? 0 : 1;
  if (!days.has(back(today, start))) return 0;
  let n = 0;
  while (days.has(back(today, start + n))) n++;
  return n;
}
