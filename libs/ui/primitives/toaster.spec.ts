import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from './toaster';

describe('Toasts', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs Undo once and closes the toast', () => {
    const toasts = new Toasts();
    const undo = vi.fn();
    const toast = toasts.show('success', 'Ward 3B deactivated', { undo });
    expect(toasts.items()[0]?.undo).toBe(true);
    toasts.undo(toast.id);
    toasts.undo(toast.id);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(toasts.items()).toEqual([]);
  });

  it('keeps Undo for 8 seconds, then the toast and its Undo are gone', () => {
    const toasts = new Toasts();
    const undo = vi.fn();
    const toast = toasts.show('success', 'Ward 3B deactivated', { undo });
    vi.advanceTimersByTime(7999);
    expect(toasts.items()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts.items()).toEqual([]);
    toasts.undo(toast.id);
    expect(undo).not.toHaveBeenCalled();
  });

  it('hides success after 4 s and warning after 6 s, keeps errors', () => {
    const toasts = new Toasts();
    toasts.show('success', 'Saved');
    toasts.show('warning', 'Check the rate');
    toasts.show('error', 'Could not save');
    vi.advanceTimersByTime(4000);
    expect(toasts.items().map((t) => t.tone)).toEqual(['warning', 'error']);
    vi.advanceTimersByTime(2000);
    expect(toasts.items().map((t) => t.tone)).toEqual(['error']);
    vi.advanceTimersByTime(60_000);
    expect(toasts.items()).toHaveLength(1);
  });

  it('shows at most three; a toast pushed out loses its Undo', () => {
    const toasts = new Toasts();
    const undo = vi.fn();
    const first = toasts.show('success', 'One', { undo });
    toasts.show('error', 'Two');
    toasts.show('error', 'Three');
    toasts.show('error', 'Four');
    expect(toasts.items().map((t) => t.text)).toEqual(['Two', 'Three', 'Four']);
    toasts.undo(first.id);
    expect(undo).not.toHaveBeenCalled();
  });

  it('keeps an error toast but ends its Undo after 8 s', () => {
    const toasts = new Toasts();
    const undo = vi.fn();
    const toast = toasts.show('error', 'Could not finish the import', { undo });
    vi.advanceTimersByTime(8000);
    expect(toasts.items()).toHaveLength(1);
    expect(toasts.items()[0]?.undo).toBe(false);
    toasts.undo(toast.id);
    expect(undo).not.toHaveBeenCalled();
  });
});
