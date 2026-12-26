import { describe, expect, it } from 'vitest';
import { GRID_VIRTUAL_ABOVE, rendersVirtually } from './grid-virtual';

describe('virtual scrolling of a grid', () => {
  it('starts above 100 rows on a page (standard 04 §5, AC 1)', () => {
    expect(GRID_VIRTUAL_ABOVE).toBe(100);
    expect(rendersVirtually(false, 100)).toBe(false);
    expect(rendersVirtually(false, 101)).toBe(true);
    expect(rendersVirtually(false, 200)).toBe(true);
  });

  it('stays on for a grid the screen marks virtual, whatever its row count', () => {
    expect(rendersVirtually(true, 0)).toBe(true);
    expect(rendersVirtually(true, 20)).toBe(true);
  });
});
