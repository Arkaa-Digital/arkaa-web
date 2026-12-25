import { describe, expect, it } from 'vitest';
import { type SelectOption, choose, filterOptions, firstEnabled } from './select-options';

const opt = (label: string, disabled = false): SelectOption => ({ value: label, label, disabled });

describe('filterOptions', () => {
  const options = [
    opt('Oncology'),
    opt('Cardiac surgery'),
    opt('Paediatric cardiology'),
    opt('Cardiology'),
  ];

  it('keeps labels containing the query, those starting with it first', () => {
    expect(filterOptions(options, 'car').map((o) => o.label)).toEqual([
      'Cardiac surgery',
      'Cardiology',
      'Paediatric cardiology',
    ]);
  });
  it('ignores case, accents and surrounding spaces', () => {
    expect(filterOptions([opt('Café clinic')], ' CAFE ').map((o) => o.label)).toEqual([
      'Café clinic',
    ]);
  });
  it('returns every option for an empty query', () => {
    expect(filterOptions(options, '')).toHaveLength(4);
  });
});

describe('firstEnabled', () => {
  it('skips disabled options', () => {
    expect(firstEnabled([opt('A', true), opt('B')])).toBe(1);
    expect(firstEnabled([opt('A', true)])).toBe(-1);
  });
});

describe('choose', () => {
  it('replaces a single choice', () => {
    expect(choose(['a'], 'b', false)).toEqual(['b']);
  });
  it('toggles a choice of a multi-select', () => {
    expect(choose(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(choose(['a', 'b'], 'a', true)).toEqual(['b']);
  });
});
