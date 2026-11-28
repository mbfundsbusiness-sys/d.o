import { describe, expect, it } from 'vitest';
import { adjust, isCorrect, MAX_LEVEL, nextQuestion, playStreak, rng, startLevel, type Question, type Session } from '@/lib/maths/game';

const q = (answer: number, dp = 0): Question => ({ prompt: '', answer, dp, category: 'arithmetic', level: 1 });
const sess = (played_on: string, end_level = 4): Session => ({ played_on, score: 10, correct: 5, attempts: 6, end_level });

describe('mental maths', () => {
  it('generates questions with finite answers at every level and category', () => {
    const r = rng(42);
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (const cat of ['arithmetic', 'percent', 'trading'] as const) {
        for (let i = 0; i < 30; i++) {
          const x = nextQuestion(r, level, cat);
          expect(Number.isFinite(x.answer)).toBe(true);
          expect(x.prompt.length).toBeGreaterThan(0);
          expect(x.level).toBe(level);
        }
      }
    }
  });

  it('replays the same round from the same seed', () => {
    const a = nextQuestion(rng(7), 5), b = nextQuestion(rng(7), 5);
    expect(a).toEqual(b);
  });

  it('marks answers within the rounding, ignoring £, commas, % and R', () => {
    expect(isCorrect(q(1250), '£1,250')).toBe(true);
    expect(isCorrect(q(12.5, 1), '12.5%')).toBe(true);
    expect(isCorrect(q(2.5, 1), '+2.5R')).toBe(true);
    expect(isCorrect(q(6.67, 2), '6.67')).toBe(true);
    expect(isCorrect(q(6.67, 2), '6.7')).toBe(false);
    expect(isCorrect(q(0), '')).toBe(false);
  });

  it('steps up after three right in a row and down after a miss', () => {
    let s = { level: 3, streak: 0 };
    s = adjust(s.level, s.streak, true);
    s = adjust(s.level, s.streak, true);
    expect(s.level).toBe(3);
    s = adjust(s.level, s.streak, true);
    expect(s).toEqual({ level: 4, streak: 0 });
    expect(adjust(4, 2, false)).toEqual({ level: 3, streak: 0 });
    expect(adjust(1, 0, false).level).toBe(1);
  });

  it('starts a round a step below recent end levels, and counts the daily streak', () => {
    expect(startLevel([])).toBe(2);
    expect(startLevel([sess('2026-11-28', 6), sess('2026-11-27', 4)])).toBe(4);
    expect(playStreak([sess('2026-11-28'), sess('2026-11-27'), sess('2026-11-25')], '2026-11-28')).toBe(2);
    expect(playStreak([sess('2026-11-27'), sess('2026-11-26')], '2026-11-28')).toBe(2);
    expect(playStreak([sess('2026-11-25')], '2026-11-28')).toBe(0);
  });
});
