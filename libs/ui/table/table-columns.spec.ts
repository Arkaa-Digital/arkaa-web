import { describe, expect, it } from 'vitest';
import type { Column } from './export';
import {
  columnMenu,
  pinnedLeft,
  rowSpan,
  SELECTION_WIDTH,
  splitRowActions,
  toggleColumn,
  visibleColumns,
} from './table-columns';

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

describe('pinnedLeft (WEB-035 pinned identity column)', () => {
  it('pins the first shown column next to the selection column', () => {
    expect(pinnedLeft(0, true)).toBe(SELECTION_WIDTH);
    expect(SELECTION_WIDTH).toBe(40);
  });

  it('pins the first shown column at the edge when there is no selection column', () => {
    expect(pinnedLeft(0, false)).toBe(0);
  });

  it('leaves the other columns free to scroll', () => {
    expect(pinnedLeft(1, true)).toBeNull();
    expect(pinnedLeft(4, false)).toBeNull();
  });
});

describe('splitRowActions (WEB-035 row actions)', () => {
  const items = [
    { id: 'VIEW', label: 'View details', icon: 'edit' as const },
    { id: 'PRINT', label: 'Print slip', icon: 'printer' as const },
    { id: 'DEACTIVATE', label: 'Deactivate', danger: true },
  ];

  it('shows the most common action as an icon button and the rest in the menu', () => {
    const split = splitRowActions(items, 'PRINT');
    expect(split.primary?.id).toBe('PRINT');
    expect(split.menu.map((item) => item.id)).toEqual(['VIEW', 'DEACTIVATE']);
  });

  it('keeps every action in the menu without a primary action', () => {
    expect(splitRowActions(items, null)).toEqual({ primary: null, menu: items });
  });

  it('keeps an action without an icon, or an unknown id, in the menu', () => {
    expect(splitRowActions(items, 'DEACTIVATE')).toEqual({ primary: null, menu: items });
    expect(splitRowActions(items, 'NONE')).toEqual({ primary: null, menu: items });
  });

  it('keeps a disabled action in the menu instead of an enabled icon button', () => {
    const locked = items.map((item) => (item.id === 'PRINT' ? { ...item, disabled: true } : item));
    expect(splitRowActions(locked, 'PRINT')).toEqual({ primary: null, menu: locked });
  });

  it('never offers a danger action as the one-click icon', () => {
    const risky = [{ id: 'DELETE', label: 'Delete', icon: 'delete' as const, danger: true }];
    expect(splitRowActions(risky, 'DELETE').primary).toBeNull();
  });
});
