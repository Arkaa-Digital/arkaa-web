import { describe, expect, it } from 'vitest';
import { bulkLabel, rangeLabel } from './grid-footer';

describe('grid bulk bar and footer (WEB-035)', () => {
  it('counts the selected rows (AC 4)', () => {
    expect(bulkLabel(1)).toBe('1 selected');
    expect(bulkLabel(3)).toBe('3 selected');
    expect(bulkLabel(1234)).toBe('1,234 selected');
  });

  it('shows the loaded range against the matching total', () => {
    expect(rangeLabel(50, 1234)).toBe('1-50 of 1,234');
    expect(rangeLabel(7, 7)).toBe('1-7 of 7');
    expect(rangeLabel(0, 0)).toBe('0 of 0');
  });

  it('shows only the loaded count when the source gives no total', () => {
    expect(rangeLabel(50, null)).toBe('1-50');
    expect(rangeLabel(0, null)).toBe('0');
  });
});
