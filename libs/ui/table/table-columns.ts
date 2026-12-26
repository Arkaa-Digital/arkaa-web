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

/** Width in pixels of the selection column (`w-10`); the pinned identity column starts after it. */
export const SELECTION_WIDTH = 40;

/**
 * Left offset of a pinned column (standard 04 §5): only the identity column, the first one shown,
 * is pinned, next to the selection column when the grid has one. Other columns scroll (null).
 */
export function pinnedLeft(shownIndex: number, selection: boolean): number | null {
  if (shownIndex !== 0) return null;
  return selection ? SELECTION_WIDTH : 0;
}

/**
 * Row actions (standard 04 §5): the most common action as an icon button, the rest in the `...`
 * menu. The primary action needs an icon and is never a danger action or a disabled one; those stay
 * in the menu, which shows a disabled item as unavailable.
 */
export function splitRowActions(
  items: MenuItem[],
  primaryId: string | null,
): { primary: MenuItem | null; menu: MenuItem[] } {
  const primary =
    items.find((item) => item.id === primaryId && item.icon && !item.danger && !item.disabled) ??
    null;
  return { primary, menu: primary ? items.filter((item) => item !== primary) : items };
}
