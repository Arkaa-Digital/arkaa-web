import { describe, expect, it } from 'vitest';
import { localDate } from './local-date';

describe('localDate', () => {
  const lateUtc = new Date('2026-12-31T20:00:00Z');

  it('uses the calendar date of the given time zone', () => {
    expect(localDate('Asia/Kolkata', lateUtc)).toBe('2027-01-01');
    expect(localDate('America/New_York', lateUtc)).toBe('2026-12-31');
  });

  it('falls back to UTC for a missing or unknown zone', () => {
    expect(localDate(null, lateUtc)).toBe('2026-12-31');
    expect(localDate('Not/AZone', lateUtc)).toBe('2026-12-31');
  });

  it('always returns YYYY-MM-DD', () => {
    expect(localDate('Asia/Kolkata', new Date('0999-03-04T00:00:00Z'))).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });
});
