import type { MenuItem } from '../primitives/menu';
import type { Column } from './export';

/** Columns still shown, in their configured order. */
export function visibleColumns<T>(columns: Column<T>[], hidden: ReadonlySet<string>): Column<T>[] {
  return columns.filter((column) => !hidden.has(column.key));
}

/** Show or hide one column; the last visible column stays (returns the same set). */
export function toggleColumn<T>(
  hidden: ReadonlySet<string>,
  key: string,
  columns: Column<T>[],
): ReadonlySet<string> {
  const next = new Set(hidden);
  if (next.delete(key)) return next;
  if (visibleColumns(columns, hidden).length <= 1) return hidden;
  next.add(key);
  return next;
}

/** Column chooser items: one checkbox per column; the only visible column cannot be cleared. */
export function columnMenu<T>(columns: Column<T>[], hidden: ReadonlySet<string>): MenuItem[] {
  const lastVisible = visibleColumns(columns, hidden).length <= 1;
  return columns.map((column) => {
    const checked = !hidden.has(column.key);
    return { id: column.key, label: column.header, checked, disabled: checked && lastVisible };
  });
}

/**
 * Column span of a full-width row (loading, empty, error): the shown columns plus the selection
 * and row actions columns only when the header draws them.
 */
export function rowSpan(shown: number, extra: { selection: boolean; actions: boolean }): number {
  return shown + (extra.selection ? 1 : 0) + (extra.actions ? 1 : 0);
}
