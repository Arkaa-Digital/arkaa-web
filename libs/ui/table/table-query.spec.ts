import { describe, expect, it } from 'vitest';
import { buildQuery, viewOrder } from './table-query';

const base = {
  searchType: '',
  searchTypes: [{ code: 'UHID', label: 'UHID' }],
  text: 'U-1',
  filters: { gender: 'F' },
  cursor: null,
};

describe('buildQuery', () => {
  it('defaults the search type to the first option', () => {
    expect(buildQuery({ ...base, sort: null, serverSort: false }).searchType).toBe('UHID');
  });

  it('sends the sort to the server only when the server sorts', () => {
    const sort = { key: 'name', direction: 'desc' } as const;
    expect(buildQuery({ ...base, sort, serverSort: true })).toEqual({
      searchType: 'UHID',
      text: 'U-1',
      filters: { gender: 'F' },
      cursor: null,
      sort,
    });
    expect(buildQuery({ ...base, sort, serverSort: false }).sort).toBeNull();
  });
});

describe('viewOrder', () => {
  const rows = [{ name: 'b' }, { name: 'a' }];
  const sort = { key: 'name', direction: 'asc' } as const;

  it('sorts loaded rows in the browser by default', () => {
    expect(viewOrder(rows, sort, false).map((r) => r.name)).toEqual(['a', 'b']);
  });

  it('keeps the server order when the server sorts', () => {
    expect(viewOrder(rows, sort, true)).toBe(rows);
  });
});
