import { describe, expect, it } from 'vitest';
import { ariaSort, nextSort, sortRows } from './table-sort';

interface Row {
  name: string;
  due: number | null;
}

const rows: Row[] = [
  { name: 'Test 10', due: 5 },
  { name: 'test 2', due: null },
  { name: 'Test 1', due: 20 },
];

describe('nextSort', () => {
  it('cycles ascending, descending, unsorted on the same column', () => {
    expect(nextSort(null, 'name')).toEqual({ key: 'name', direction: 'asc' });
    expect(nextSort({ key: 'name', direction: 'asc' }, 'name')).toEqual({
      key: 'name',
      direction: 'desc',
    });
    expect(nextSort({ key: 'name', direction: 'desc' }, 'name')).toBeNull();
  });

  it('starts ascending when another column is chosen', () => {
    expect(nextSort({ key: 'name', direction: 'desc' }, 'due')).toEqual({
      key: 'due',
      direction: 'asc',
    });
  });
});

describe('sortRows', () => {
  it('sorts text naturally and ignores case', () => {
    const names = sortRows(rows, { key: 'name', direction: 'asc' }).map((r) => r.name);
    expect(names).toEqual(['Test 1', 'test 2', 'Test 10']);
  });

  it('sorts numbers descending and keeps empty values last', () => {
    expect(sortRows(rows, { key: 'due', direction: 'desc' }).map((r) => r.due)).toEqual([
      20,
      5,
      null,
    ]);
    expect(sortRows(rows, { key: 'due', direction: 'asc' }).map((r) => r.due)).toEqual([
      5,
      20,
      null,
    ]);
  });

  it('returns the original order when unsorted and does not mutate the input', () => {
    const copy = [...rows];
    expect(sortRows(rows, null)).toBe(rows);
    sortRows(rows, { key: 'name', direction: 'asc' });
    expect(rows).toEqual(copy);
  });
});

describe('ariaSort', () => {
  it('reports the state of a column for assistive technology', () => {
    expect(ariaSort({ key: 'name', direction: 'asc' }, 'name')).toBe('ascending');
    expect(ariaSort({ key: 'name', direction: 'desc' }, 'name')).toBe('descending');
    expect(ariaSort({ key: 'name', direction: 'asc' }, 'due')).toBe('none');
  });
});
