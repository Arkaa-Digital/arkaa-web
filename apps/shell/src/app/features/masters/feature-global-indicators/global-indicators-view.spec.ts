import type { IndicatorValue } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { dropOrder, indicatorItems, ordinal, valueActions } from './global-indicators-view';

const value = (code: string, extra: Partial<IndicatorValue> = {}): IndicatorValue => ({
  code,
  display: code,
  sortOrder: 1,
  activeFrom: '2026-01-01',
  active: true,
  mapping: null,
  locked: false,
  ...extra,
});

describe('Global Indicators view (DOC-007 06)', () => {
  it('lists indicators with where they are used, never the module code', () => {
    const items = indicatorItems([
      {
        module: 'PAT',
        indicators: [{ code: 'GI:GENDER', name: 'Gender', module: 'PAT', locked: true }],
      },
      {
        module: 'ZZZ',
        indicators: [{ code: 'GI:X', name: 'Other', module: 'ZZZ', locked: false }],
      },
    ]);
    expect(items).toEqual([
      { code: 'GI:GENDER', name: 'Gender', detail: 'Patients · system list' },
      { code: 'GI:X', name: 'Other', detail: 'Shared' },
    ]);
  });

  it('moves a dragged value to its drop position, clamped to the list', () => {
    const values = ['A', 'B', 'C', 'D'].map((c) => value(c));
    expect(dropOrder(values, 0, 2)).toEqual(['B', 'C', 'A', 'D']);
    expect(dropOrder(values, 3, 0)).toEqual(['D', 'A', 'B', 'C']);
    expect(dropOrder(values, 1, 99)).toEqual(['A', 'C', 'D', 'B']);
    expect(dropOrder(values, 9, 0)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('words positions for the toast', () => {
    expect(ordinal(1)).toBe('first');
    expect(ordinal(2)).toBe('second');
    expect(ordinal(14)).toBe('number 14');
  });

  it('offers move and deactivate only where they apply (BR-MDM-01)', () => {
    const disabled = (v: IndicatorValue, i: number, n: number) =>
      valueActions(v, i, n)
        .filter((a) => a.disabled)
        .map((a) => a.id);
    expect(disabled(value('A'), 0, 3)).toEqual(['up']);
    expect(disabled(value('A'), 2, 3)).toEqual(['down']);
    expect(disabled(value('A', { locked: true }), 1, 3)).toEqual(['deactivate']);
    expect(disabled(value('A', { active: false }), 1, 3)).toEqual(['deactivate']);
  });
});
