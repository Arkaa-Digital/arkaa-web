import { describe, expect, it } from 'vitest';
import { displayDate, isoFromDisplay, maskDate, monthGrid, shiftIso } from './date-text';

describe('maskDate', () => {
  it('turns typed digits into DD-MM-YYYY', () => {
    expect(maskDate('05122026')).toBe('05-12-2026');
  });
  it('adds separators while typing and ignores other characters', () => {
    expect(maskDate('0')).toBe('0');
    expect(maskDate('051')).toBe('05-1');
    expect(maskDate('05/12')).toBe('05-12');
    expect(maskDate('05-12-2026999')).toBe('05-12-2026');
  });
});

describe('isoFromDisplay', () => {
  it('reads a complete DD-MM-YYYY date', () => {
    expect(isoFromDisplay('05-12-2026')).toBe('2026-12-05');
  });
  it('refuses impossible or incomplete dates', () => {
    expect(isoFromDisplay('31-02-2026')).toBeNull();
    expect(isoFromDisplay('29-02-2025')).toBeNull();
    expect(isoFromDisplay('05-13-2026')).toBeNull();
    expect(isoFromDisplay('05-12-26')).toBeNull();
    expect(isoFromDisplay('')).toBeNull();
  });
  it('accepts a leap day', () => {
    expect(isoFromDisplay('29-02-2028')).toBe('2028-02-29');
  });
});

describe('displayDate', () => {
  it('shows an ISO date as DD-MM-YYYY and anything else as empty', () => {
    expect(displayDate('2026-12-05')).toBe('05-12-2026');
    expect(displayDate(null)).toBe('');
    expect(displayDate('2026-02-31')).toBe('');
  });
});

describe('shiftIso', () => {
  it('moves by days across month and year ends', () => {
    expect(shiftIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftIso('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftIso('2026-12-05', 7)).toBe('2026-12-12');
  });
});

describe('monthGrid', () => {
  it('lists six Monday-first weeks with days outside the month marked', () => {
    const weeks = monthGrid(2026, 12);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    // 1 December 2026 is a Tuesday, so the grid starts on Monday 30 November.
    expect(weeks[0][0]).toEqual({ iso: '2026-11-30', day: 30, inMonth: false });
    expect(weeks[0][1]).toEqual({ iso: '2026-12-01', day: 1, inMonth: true });
    expect(weeks.flat().filter((d) => d.inMonth)).toHaveLength(31);
  });
});
