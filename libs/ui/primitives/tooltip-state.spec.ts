import { describe, expect, it } from 'vitest';
import { TooltipState } from './tooltip-state';

describe('Tooltip state', () => {
  it('shows after the hover delay and hides when the pointer leaves', () => {
    const state = new TooltipState();
    expect(state.pointerEnter()).toBe('wait');
    expect(state.visible).toBe(false);
    expect(state.delayDone()).toBe('show');
    expect(state.visible).toBe(true);
    expect(state.pointerLeave()).toBe('hide');
    expect(state.visible).toBe(false);
  });

  it('shows nothing when the pointer leaves before the delay', () => {
    const state = new TooltipState();
    state.pointerEnter();
    expect(state.pointerLeave()).toBe('none');
    expect(state.delayDone()).toBe('none');
  });

  it('shows at once on keyboard focus, never on a focus from a click', () => {
    const state = new TooltipState();
    expect(state.focus(false)).toBe('none');
    expect(state.focus(true)).toBe('show');
    expect(state.focus(true)).toBe('none');
    expect(state.blur()).toBe('hide');
  });

  it('hides on Escape', () => {
    const state = new TooltipState();
    state.focus(true);
    expect(state.escape()).toBe('hide');
    expect(state.escape()).toBe('none');
  });

  it('keeps a pressed control quiet until the pointer leaves and comes back', () => {
    const state = new TooltipState();
    state.pointerEnter();
    state.delayDone();
    expect(state.press()).toBe('hide');
    expect(state.pointerEnter()).toBe('none');
    expect(state.delayDone()).toBe('none');
    state.pointerLeave();
    expect(state.pointerEnter()).toBe('wait');
    expect(state.delayDone()).toBe('show');
  });

  it('a press during the delay cancels the tooltip', () => {
    const state = new TooltipState();
    state.pointerEnter();
    expect(state.press()).toBe('none');
    expect(state.delayDone()).toBe('none');
  });
});

describe('truncated', () => {
  it('is true only when the text is wider than its box', async () => {
    const { truncated } = await import('./tooltip');
    expect(truncated({ scrollWidth: 200, clientWidth: 120 })).toBe(true);
    expect(truncated({ scrollWidth: 121, clientWidth: 120 })).toBe(false);
    expect(truncated({ scrollWidth: 80, clientWidth: 120 })).toBe(false);
  });
});
