import { describe, expect, it } from 'vitest';
import type { Column } from './export';
import { columnMenu, rowSpan, toggleColumn, visibleColumns } from './table-columns';

interface Row {
  name: string;
  ward: string;
  beds: number;
}

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'ward', header: 'Ward' },
  { key: 'beds', header: 'Beds', numeric: true },
];

describe('visibleColumns', () => {
  it('keeps the configured order and drops hidden columns', () => {
    expect(visibleColumns(columns, new Set(['ward'])).map((c) => c.key)).toEqual(['name', 'beds']);
  });

  it('ignores hidden keys that are not columns', () => {
    expect(visibleColumns(columns, new Set(['gone']))).toHaveLength(3);
  });
});

describe('toggleColumn', () => {
  it('hides a visible column and shows it again', () => {
    const hidden = toggleColumn(new Set(), 'ward', columns);
    expect([...hidden]).toEqual(['ward']);
    expect([...toggleColumn(hidden, 'ward', columns)]).toEqual([]);
  });

  it('never hides the last visible column', () => {
    const hidden = new Set(['ward', 'beds']);
    expect(toggleColumn(hidden, 'name', columns)).toBe(hidden);
  });

  it('returns a new set so signals see the change', () => {
    const hidden = new Set<string>();
    expect(toggleColumn(hidden, 'beds', columns)).not.toBe(hidden);
  });
});

describe('columnMenu', () => {
  it('lists every column as a checkbox item with its header', () => {
    expect(columnMenu(columns, new Set(['beds']))).toEqual([
      { id: 'name', label: 'Name', checked: true, disabled: false },
      { id: 'ward', label: 'Ward', checked: true, disabled: false },
      { id: 'beds', label: 'Beds', checked: false, disabled: false },
    ]);
  });

  it('disables the only visible column so it cannot be hidden', () => {
    const items = columnMenu(columns, new Set(['ward', 'beds']));
    expect(items[0]).toEqual({ id: 'name', label: 'Name', checked: true, disabled: true });
  });
});

describe('rowSpan (loading, empty and error rows)', () => {
  it('spans the shown columns plus the selection column when rows are selectable', () => {
    expect(rowSpan(3, { selection: true, actions: false })).toBe(4);
  });

  it('leaves out the selection column when selection is off, as the header does', () => {
    expect(rowSpan(3, { selection: false, actions: false })).toBe(3);
  });

  it('adds the row actions column', () => {
    expect(rowSpan(3, { selection: false, actions: true })).toBe(4);
    expect(rowSpan(3, { selection: true, actions: true })).toBe(5);
  });
});
