import { describe, expect, it } from 'vitest';
import { GRID_VIRTUAL_ABOVE, gridAnchor, rendersVirtually } from './grid-virtual';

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

describe('the row kept in place when a grid switches to the virtual viewport', () => {
  const rows = [
    { index: 0, top: -80, bottom: -40 },
    { index: 1, top: -40, bottom: 0 },
    { index: 2, top: 0, bottom: 40 },
    { index: 3, top: 40, bottom: 80 },
    { index: 4, top: 80, bottom: 120 },
  ];

  it('keeps the first row below the sticky header at its distance from the top', () => {
    expect(gridAnchor(rows, { top: 0, header: 32 }, null)).toEqual({
      index: 2,
      offset: 0,
      focused: false,
    });
    expect(gridAnchor(rows, { top: 10, header: 32 }, null)).toEqual({
      index: 3,
      offset: 30,
      focused: false,
    });
  });

  it('keeps the focused row, and says it had the focus', () => {
    expect(gridAnchor(rows, { top: 0, header: 32 }, 4)).toEqual({
      index: 4,
      offset: 80,
      focused: true,
    });
  });

  it('falls back to the first visible row when the focused row is not rendered', () => {
    expect(gridAnchor(rows, { top: 0, header: 32 }, 9)?.index).toBe(2);
  });

  it('keeps nothing without rows below the header', () => {
    expect(gridAnchor([], { top: 0, header: 32 }, null)).toBeNull();
  });
});
