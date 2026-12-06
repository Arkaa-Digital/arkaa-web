import { describe, expect, it } from 'vitest';
import { localDate } from './local-date';

describe('localDate', () => {
  it('uses the facility time zone across the UTC day boundary', () => {
    const lateUtc = new Date('2026-12-31T20:00:00Z'); // 01:30 on 1 Jan in Asia/Kolkata
    expect(localDate('Asia/Kolkata', lateUtc)).toBe('2027-01-01');
    expect(localDate('UTC', lateUtc)).toBe('2026-12-31');
  });

  it('falls back to UTC for a missing or unknown zone', () => {
    const at = new Date('2026-12-31T20:00:00Z');
    expect(localDate('', at)).toBe('2026-12-31');
    expect(localDate('Not/AZone', at)).toBe('2026-12-31');
  });
});
