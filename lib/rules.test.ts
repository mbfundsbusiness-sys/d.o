import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, diffFromDefaults, resolveRules, setRule } from '@/lib/rules';

describe('rules', () => {
  it('fills missing keys from the defaults', () => {
    const r = resolveRules({ targets: { gym_min: 60 } });
    expect(r.targets.gym_min).toBe(60);
    expect(r.targets.trading_min).toBe(DEFAULT_RULES.targets.trading_min);
    expect(r.wake.default).toBe('09:00');
  });

  it('drops an invalid stored section instead of failing', () => {
    const r = resolveRules({ wake: { default: 'nine' }, tone: 'gentle' });
    expect(r.wake).toEqual(DEFAULT_RULES.wake);
    expect(r.tone).toBe('gentle');
  });

  it('sets a rule by path and validates it', () => {
    const ok = setRule(DEFAULT_RULES, 'rest_days', [0]);
    expect('rules' in ok && ok.rules.rest_days).toEqual([0]);
    const bad = setRule(DEFAULT_RULES, 'wake.default', '25:00');
    expect('error' in bad).toBe(true);
    const unknown = setRule(DEFAULT_RULES, 'targets.sleep_min', 30);
    expect('error' in unknown && unknown.error).toMatch(/unknown rule/);
  });

  it('stores only what differs from the defaults', () => {
    const res = setRule(DEFAULT_RULES, 'finance.day_rate', 140);
    if (!('rules' in res)) throw new Error('expected rules');
    expect(diffFromDefaults(res.rules)).toEqual({ finance: { day_rate: 140 } });
    expect(resolveRules(diffFromDefaults(res.rules)).finance.day_rate).toBe(140);
  });

  it('falls back to the default priorities when stored ones name the old uni keys', () => {
    expect(resolveRules({ priorities: ['exams', 'coursework', 'trading'] }).priorities).toEqual(DEFAULT_RULES.priorities);
  });

  it('takes a birth date only as YYYY-MM-DD', () => {
    expect('rules' in setRule(DEFAULT_RULES, 'profile.birth_date', '2004-10-22')).toBe(true);
    expect('error' in setRule(DEFAULT_RULES, 'profile.birth_date', '22/10/2004')).toBe(true);
  });
});

describe('setRule type handling', () => {
  type Leaf = { path: string; value: unknown };
  const leaves = (o: unknown, pre = ''): Leaf[] =>
    o && typeof o === 'object' && !Array.isArray(o)
      ? Object.entries(o).flatMap(([k, v]) => leaves(v, pre ? `${pre}.${k}` : k))
      : [{ path: pre, value: o }];
  const all = leaves(DEFAULT_RULES);
  const numeric = all.filter((l) => typeof l.value === 'number');
  const booleans = all.filter((l) => typeof l.value === 'boolean');

  it('covers the numeric and boolean rules', () => {
    expect(numeric.length).toBeGreaterThan(10);
    expect(booleans.length).toBeGreaterThan(4);
  });

  it.each(numeric)('$path takes a native number and its string form', ({ path, value }) => {
    for (const v of [value, String(value)]) {
      const res = setRule(DEFAULT_RULES, path, v);
      if (!('rules' in res)) throw new Error(res.error);
      const got = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], res.rules);
      expect(got).toBe(value);
    }
  });

  it.each(booleans)('$path takes a native boolean and "true"/"false"', ({ path, value }) => {
    for (const v of [value, String(value), String(!value)]) {
      const res = setRule(DEFAULT_RULES, path, v);
      if (!('rules' in res)) throw new Error(res.error);
      const got = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], res.rules);
      expect(got).toBe(v === true || v === 'true');
    }
  });

  it('accepts 0 for the track targets and reads it back', () => {
    for (const k of ['study_min', 'economics_min', 'botcouncil_min', 'language_min']) {
      const res = setRule(DEFAULT_RULES, `targets.${k}`, '0');
      expect('rules' in res && res.rules.targets[k as keyof typeof res.rules.targets]).toBe(0);
    }
    const rate = setRule(DEFAULT_RULES, 'finance.day_rate', 0);
    expect('rules' in rate && rate.rules.finance.day_rate).toBe(0);
  });

  it('writing the current value again succeeds', () => {
    const res = setRule(DEFAULT_RULES, 'targets.gym_min', DEFAULT_RULES.targets.gym_min);
    expect('rules' in res).toBe(true);
  });

  it('still rejects the wrong type, naming path, expected and received type', () => {
    const res = setRule(DEFAULT_RULES, 'wake.default', 900);
    expect('error' in res && res.error).toMatch(/^wake\.default: expected string, received number/);
    const bad = setRule(DEFAULT_RULES, 'targets.gym_min', 'forty');
    expect('error' in bad && bad.error).toMatch(/^targets\.gym_min: expected number, received string/);
    const arr = setRule(DEFAULT_RULES, 'targets.study_min', [0]);
    expect('error' in arr && arr.error).toMatch(/expected number, received array/);
  });

  it('keeps unknown paths as "unknown rule"', () => {
    for (const p of ['rewards.balance', 'free_time', 'targets.study']) {
      const res = setRule(DEFAULT_RULES, p, 0);
      expect('error' in res && res.error).toBe(`unknown rule "${p}"`);
    }
  });
});
