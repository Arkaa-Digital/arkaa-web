/** What a grid shows when it has no rows (standard 04 §5, States). */
export type GridEmptyState = 'error' | 'loading' | 'filtered' | 'empty';

/** Skeleton rows while a grid loads: always 8, at row height, never a spinner over data. */
export const GRID_SKELETON_ROWS = 8;

/** True when typed search text or any filter value narrows the list. */
export function hasActiveFilters(text: string, filters: Record<string, string>): boolean {
  return text.trim() !== '' || Object.values(filters).some((value) => value !== '');
}

/**
 * The state of a grid without rows: an error wins (retry), then loading (skeleton), then
 * filtered-to-nothing ("No matching rows" with Clear filters), else empty (names what is missing).
 */
export function gridEmptyState(options: {
  error: string;
  loading: boolean;
  text: string;
  filters: Record<string, string>;
}): GridEmptyState {
  if (options.error) return 'error';
  if (options.loading) return 'loading';
  return hasActiveFilters(options.text, options.filters) ? 'filtered' : 'empty';
}
