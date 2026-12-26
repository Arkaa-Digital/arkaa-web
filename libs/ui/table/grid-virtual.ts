/** Rows on a page above which a grid renders only the visible rows (standard 04 §5). */
export const GRID_VIRTUAL_ABOVE = 100;

/**
 * True when a grid renders through the virtual viewport: always when the screen asks for it,
 * otherwise once the loaded rows pass `GRID_VIRTUAL_ABOVE`.
 */
export function rendersVirtually(forced: boolean, rows: number): boolean {
  return forced || rows > GRID_VIRTUAL_ABOVE;
}

/** A row the grid keeps in place, and its distance in pixels from the top of the scroll area. */
export interface GridAnchor {
  index: number;
  offset: number;
  focused: boolean;
}

/**
 * The row to keep in place when a grid switches to the virtual viewport: the focused row when a
 * row has the focus, else the first row not hidden under the sticky header.
 */
export function gridAnchor(
  rows: readonly { index: number; top: number; bottom: number }[],
  area: { top: number; header: number },
  focusedIndex: number | null,
): GridAnchor | null {
  const focused = focusedIndex === null ? undefined : rows.find((r) => r.index === focusedIndex);
  const row = focused ?? rows.find((r) => r.bottom > area.top + area.header);
  return row ? { index: row.index, offset: row.top - area.top, focused: !!focused } : null;
}
