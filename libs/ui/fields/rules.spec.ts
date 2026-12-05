import { describe, expect, it } from 'vitest';
import { ageFrom, checkFile, DIGIT_FIELDS, dobFromAge, maskDigits, validateAge } from './rules';

describe('digit fields', () => {
  it('accept exactly the documented number of digits', () => {
    expect(DIGIT_FIELDS.mobile.valid('9876543210')).toBe(true);
    expect(DIGIT_FIELDS.mobile.valid('987654321')).toBe(false);
    expect(DIGIT_FIELDS.pincode.valid('560001')).toBe(true);
    expect(DIGIT_FIELDS.pincode.valid('56000a')).toBe(false);
    expect(DIGIT_FIELDS.aadhaar.valid('123412341234')).toBe(true);
    expect(DIGIT_FIELDS.aadhaar.valid('1234 1234 1234')).toBe(false);
  });

  it('mask all but the last four digits in groups of four', () => {
    expect(maskDigits('123412345678')).toBe('XXXX XXXX 5678');
    expect(maskDigits('12')).toBe('12');
  });
});

describe('date of birth and age', () => {
  const today = new Date(2026, 11, 5);

  it('derives years, months and days from the date of birth', () => {
    expect(ageFrom(new Date(1990, 5, 20), today)).toEqual({ years: 36, months: 5, days: 15 });
    expect(ageFrom(new Date(2026, 10, 30), today)).toEqual({ years: 0, months: 0, days: 5 });
    expect(ageFrom(new Date(2024, 1, 29), new Date(2025, 1, 28))).toEqual({
      years: 0,
      months: 11,
      days: 30,
    });
  });

  it('estimates the date of birth from an age', () => {
    expect(dobFromAge({ years: 36, months: 5, days: 15 }, today)).toEqual(new Date(1990, 5, 20));
  });

  it('enforces the registration limits', () => {
    expect(validateAge({ years: 150, months: 11, days: 30 })).toBeNull();
    expect(validateAge({ years: 151, months: 0, days: 0 })).toMatch(/years/);
    expect(validateAge({ years: 1, months: 12, days: 0 })).toMatch(/months/);
    expect(validateAge({ years: 1, months: 0, days: 31 })).toMatch(/days/);
    expect(ageFrom(new Date(2026, 11, 6), today)).toBeNull();
  });
});

describe('checkFile', () => {
  const photo = { types: ['image/jpeg'], maxBytes: 200 * 1024 };

  it('accepts files within type and size limits', () => {
    expect(checkFile({ name: 'a.jpg', type: 'image/jpeg', size: 1000 }, photo)).toBeNull();
  });

  it('explains what is wrong otherwise', () => {
    expect(checkFile({ name: 'a.png', type: 'image/png', size: 1000 }, photo)).toMatch(/type/);
    expect(checkFile({ name: 'a.jpg', type: 'image/jpeg', size: 300 * 1024 }, photo)).toMatch(
      /200 KB/,
    );
  });
});
