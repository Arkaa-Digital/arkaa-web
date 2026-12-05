/** Field rules from the registration screen (data dictionary registration-screen.csv). */

export interface DigitField {
  length: number;
  prefix?: string;
  masked?: boolean;
  message: string;
  valid(value: string): boolean;
}

const digits = (length: number) => (value: string) => new RegExp(`^\\d{${length}}$`).test(value);

export const DIGIT_FIELDS: Record<'mobile' | 'pincode' | 'aadhaar', DigitField> = {
  mobile: {
    length: 10,
    prefix: '+91',
    message: 'Enter a 10-digit mobile number',
    valid: digits(10),
  },
  pincode: { length: 6, message: 'Enter a 6-digit pincode', valid: digits(6) },
  aadhaar: {
    length: 12,
    masked: true,
    message: 'Enter the 12-digit Aadhaar number',
    valid: digits(12),
  },
};

export type DigitFieldKind = keyof typeof DIGIT_FIELDS;

/** Shows only the last four digits, grouped in fours: XXXX XXXX 5678. */
export function maskDigits(value: string): string {
  if (value.length <= 4) return value;
  const masked = 'X'.repeat(value.length - 4) + value.slice(-4);
  return masked.replace(/(.{4})(?=.)/g, '$1 ');
}

export interface Age {
  years: number;
  months: number;
  days: number;
}

/** Age in years, months and days on `today`; null for a date of birth in the future. */
export function ageFrom(dob: Date, today: Date): Age | null {
  if (dob.getTime() > today.getTime()) return null;
  let years = today.getFullYear() - dob.getFullYear();
  let months = today.getMonth() - dob.getMonth();
  let days = today.getDate() - dob.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(today.getFullYear(), today.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

/** Estimated date of birth when only the age is known. */
export function dobFromAge(age: Age, today: Date): Date {
  return new Date(
    today.getFullYear() - age.years,
    today.getMonth() - age.months,
    today.getDate() - age.days,
  );
}

/** Registration limits: years 0-150, months 0-11, days 0-30. */
export function validateAge(age: Age): string | null {
  const within = (value: number, max: number) =>
    Number.isInteger(value) && value >= 0 && value <= max;
  if (!within(age.years, 150)) return 'Age in years must be 0 to 150';
  if (!within(age.months, 11)) return 'Age in months must be 0 to 11';
  if (!within(age.days, 30)) return 'Age in days must be 0 to 30';
  return null;
}

export interface FileLimits {
  types: string[];
  maxBytes: number;
}

export function checkFile(file: Pick<File, 'name' | 'type' | 'size'>, limits: FileLimits) {
  if (!limits.types.includes(file.type)) return `${file.name}: file type not allowed`;
  if (file.size > limits.maxBytes) {
    return `${file.name}: larger than ${Math.round(limits.maxBytes / 1024)} KB`;
  }
  return null;
}
