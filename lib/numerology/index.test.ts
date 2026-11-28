import { describe, expect, it } from 'vitest';
import { birthdayNumber, chineseZodiac, dayNumbers, lifePath, personalDay, personalMonth, personalYear, reduce, universalDay } from '@/lib/numerology';

const BIRTH = '2004-10-22';

describe('numerology', () => {
  it('reduces to one digit, keeping master numbers', () => {
    expect(reduce(29)).toBe(11);
    expect(reduce(29, false)).toBe(2);
    expect(reduce(22)).toBe(22);
    expect(reduce(38)).toBe(11);
    expect(reduce(1999)).toBe(1);
  });

  it('works out the profile for 22/10/2004', () => {
    expect(lifePath(BIRTH)).toBe(11); // 2+2+1+0+2+0+0+4
    expect(birthdayNumber(BIRTH)).toBe(22);
    expect(chineseZodiac(BIRTH)).toEqual({ animal: 'Monkey', element: 'Wood', check: false });
  });

  it('counts personal cycles from the calendar year', () => {
    // 2+2 + 1+0 + 2+0+2+6 = 15 -> 6
    expect(personalYear(BIRTH, '2026-11-28')).toBe(6);
    // 6 + 1+1 = 8
    expect(personalMonth(BIRTH, '2026-11-28')).toBe(8);
    // 8 + 2+8 = 18 -> 9
    expect(personalDay(BIRTH, '2026-11-28')).toBe(9);
  });

  it('works out the universal day', () => {
    expect(universalDay('2026-11-28')).toBe(22); // 2+0+2+6+1+1+2+8 = 22, a master day
    expect(universalDay('2026-11-29')).toBe(5); // 23 -> 5
  });

  it('flags a January/February birthday for the Lunar New Year check', () => {
    expect(chineseZodiac('2000-01-15').check).toBe(true);
    expect(dayNumbers('2026-11-28', null).profile).toBeNull();
  });
});
