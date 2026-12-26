import { describe, expect, it } from 'vitest';
import { GRID_SKELETON_ROWS, gridEmptyState, hasActiveFilters } from './grid-states';

describe('grid states without rows', () => {
  const base = { error: '', loading: false, text: '', filters: {} };

  it('shows "No matching rows" with Clear filters when a filter matches nothing (AC 6)', () => {
    expect(gridEmptyState({ ...base, filters: { status: 'INACTIVE' } })).toBe('filtered');
    expect(gridEmptyState({ ...base, text: 'zz' })).toBe('filtered');
  });

  it('names what is missing when nothing narrows the list', () => {
    expect(gridEmptyState(base)).toBe('empty');
    expect(gridEmptyState({ ...base, text: '   ', filters: { status: '' } })).toBe('empty');
  });

  it('lets an error win over loading, and loading over empty', () => {
    expect(gridEmptyState({ ...base, error: 'The list could not be loaded.', loading: true })).toBe(
      'error',
    );
    expect(gridEmptyState({ ...base, loading: true, filters: { status: 'A' } })).toBe('loading');
  });

  it('counts only non-empty filter values and trimmed text', () => {
    expect(hasActiveFilters('', { a: '', b: '' })).toBe(false);
    expect(hasActiveFilters(' x ', {})).toBe(true);
    expect(hasActiveFilters('', { a: 'Y' })).toBe(true);
  });

  it('loads with 8 skeleton rows', () => {
    expect(GRID_SKELETON_ROWS).toBe(8);
  });
});
