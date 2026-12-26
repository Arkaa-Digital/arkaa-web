/** Rows on a page above which a grid renders only the visible rows (standard 04 §5). */
export const GRID_VIRTUAL_ABOVE = 100;

/**
 * True when a grid renders through the virtual viewport: always when the screen asks for it,
 * otherwise once the loaded rows pass `GRID_VIRTUAL_ABOVE`.
 */
export function rendersVirtually(forced: boolean, rows: number): boolean {
  return forced || rows > GRID_VIRTUAL_ABOVE;
}
