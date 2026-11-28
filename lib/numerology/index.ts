// Pythagorean numerology as taught in GG33 (Gary the Numbers Guy): reduce dates to a
// single digit, keeping the master numbers 11, 22 and 33. Pure functions; the
// meanings are short study prompts, not predictions.

export const MASTER = [11, 22, 33] as const;

const digitSum = (n: number) => String(Math.abs(n)).split('').reduce((t, d) => t + Number(d), 0);

/** Adds digits until one digit is left, stopping early on 11, 22 or 33 when `keepMaster`. */
export function reduce(n: number, keepMaster = true): number {
  let x = Math.abs(n);
  while (x > 9 && !(keepMaster && (MASTER as readonly number[]).includes(x))) x = digitSum(x);
  return x;
}

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
};

/** Life Path: every digit of the birth date added together, then reduced (22/10/2004 -> 11). */
export function lifePath(birthISO: string): number {
  return reduce(digitSum(Number(birthISO.replace(/-/g, ''))));
}

/** Birthday number: the day of the month you were born, reduced (22 stays 22). */
export function birthdayNumber(birthISO: string): number {
  return reduce(parts(birthISO).d);
}

/** Universal Year/Month/Day: the same for everyone on a date. */
export function universalYear(dateISO: string): number {
  return reduce(digitSum(parts(dateISO).y));
}
export function universalMonth(dateISO: string): number {
  const { y, m } = parts(dateISO);
  return reduce(digitSum(y) + digitSum(m));
}
export function universalDay(dateISO: string): number {
  return reduce(digitSum(Number(dateISO.replace(/-/g, ''))));
}

/** Personal Year: birth day + birth month + the calendar year (runs 1 Jan to 31 Dec). */
export function personalYear(birthISO: string, dateISO: string): number {
  const b = parts(birthISO);
  return reduce(digitSum(b.d) + digitSum(b.m) + digitSum(parts(dateISO).y), false);
}
export function personalMonth(birthISO: string, dateISO: string): number {
  return reduce(personalYear(birthISO, dateISO) + digitSum(parts(dateISO).m), false);
}
export function personalDay(birthISO: string, dateISO: string): number {
  return reduce(personalMonth(birthISO, dateISO) + digitSum(parts(dateISO).d), false);
}

const ANIMALS = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const ELEMENTS = ['Metal', 'Metal', 'Water', 'Water', 'Wood', 'Wood', 'Fire', 'Fire', 'Earth', 'Earth'];

/**
 * Chinese zodiac by Gregorian year. Lunar New Year falls between 21 Jan and 20 Feb,
 * so a January or February birthday may belong to the year before: `check` says so.
 */
export function chineseZodiac(birthISO: string): { animal: string; element: string; check: boolean } {
  const { y, m } = parts(birthISO);
  return { animal: ANIMALS[(((y - 1900) % 12) + 12) % 12], element: ELEMENTS[y % 10], check: m <= 2 };
}

export const MEANING: Record<number, string> = {
  1: 'new starts, leadership, independence',
  2: 'patience, partnership, timing',
  3: 'expression, creativity, communication',
  4: 'structure, hard work, discipline',
  5: 'change, freedom, risk',
  6: 'responsibility, home, service',
  7: 'study, analysis, going inward',
  8: 'money, power, results (GG33 calls it the money number)',
  9: 'endings, completion, letting go',
  11: 'master 11: intuition, insight, the visionary',
  22: 'master 22: the master builder, big plans made real',
  33: 'master 33: the master teacher (GG33 is named for it)',
};

export type NumbersProfile = {
  birth: string;
  lifePath: number;
  birthday: number;
  zodiac: { animal: string; element: string; check: boolean };
  personalYear: number;
  personalMonth: number;
  personalDay: number;
};

export type DayNumbers = { date: string; universalDay: number; profile: NumbersProfile | null };

export function dayNumbers(dateISO: string, birthISO: string | null): DayNumbers {
  return {
    date: dateISO,
    universalDay: universalDay(dateISO),
    profile: birthISO
      ? {
          birth: birthISO,
          lifePath: lifePath(birthISO),
          birthday: birthdayNumber(birthISO),
          zodiac: chineseZodiac(birthISO),
          personalYear: personalYear(birthISO, dateISO),
          personalMonth: personalMonth(birthISO, dateISO),
          personalDay: personalDay(birthISO, dateISO),
        }
      : null,
  };
}

/** One-line summary for prompts. */
export function describeNumbers(n: DayNumbers): string {
  const u = `Universal Day ${n.universalDay} (${MEANING[n.universalDay]})`;
  if (!n.profile) return `${n.date}: ${u}. Birth date unknown, so no personal numbers (ask for it and save it with set_rule "profile.birth_date").`;
  const p = n.profile;
  return (
    `${n.date}: ${u}; Personal Day ${p.personalDay} (${MEANING[p.personalDay]}), Personal Month ${p.personalMonth}, Personal Year ${p.personalYear} (${MEANING[p.personalYear]}). ` +
    `Profile: born ${p.birth}, Life Path ${p.lifePath} (${MEANING[p.lifePath]}), Birthday ${p.birthday}, ${p.zodiac.element} ${p.zodiac.animal}${p.zodiac.check ? ' (check: born before Lunar New Year?)' : ''}.`
  );
}
