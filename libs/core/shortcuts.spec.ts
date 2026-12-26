import { describe, expect, it, vi } from 'vitest';
import { ShortcutMap, type ShortcutEvent } from './shortcuts';

function key(init: Partial<ShortcutEvent> & { key: string }): ShortcutEvent & {
  preventDefault: ReturnType<typeof vi.fn>;
} {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    defaultPrevented: false,
    code: '',
    preventDefault: vi.fn(),
    ...init,
  };
}

function shortcuts() {
  const actions = { search: vi.fn(), section: vi.fn(), close: vi.fn() };
  const map = new ShortcutMap({
    focusSearch: actions.search,
    openSection: actions.section,
    closeDrawer: actions.close,
  });
  return { map, ...actions };
}

describe('ShortcutMap (BR-SHL-06)', () => {
  it('Ctrl+K focuses global search and blocks the browser default', () => {
    const { map, search } = shortcuts();
    const event = key({ key: 'k', ctrlKey: true });
    expect(map.handle(event)).toBe(true);
    expect(search).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('Alt+1..9 opens menu sections by position', () => {
    const { map, section } = shortcuts();
    map.handle(key({ key: '¡', code: 'Digit1', altKey: true }));
    map.handle(key({ key: '9', code: 'Digit9', altKey: true }));
    expect(section.mock.calls).toEqual([[0], [8]]);
    expect(map.handle(key({ key: '0', code: 'Digit0', altKey: true }))).toBe(false);
  });

  it('Esc already handled by a field or popup closes nothing more', () => {
    const { map, close } = shortcuts();
    expect(map.handle(key({ key: 'Escape', defaultPrevented: true }))).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });

  it('Ctrl+S already handled by an open drawer saves nothing more on the screen', () => {
    const { map } = shortcuts();
    const save = vi.fn();
    map.register({ save });
    expect(map.handle(key({ key: 's', ctrlKey: true, defaultPrevented: true }))).toBe(false);
    expect(save).not.toHaveBeenCalled();
    expect(map.handle(key({ key: 's', ctrlKey: true }))).toBe(true);
    expect(save).toHaveBeenCalledOnce();
  });

  it('Esc closes the open drawer', () => {
    const { map, close } = shortcuts();
    expect(map.handle(key({ key: 'Escape' }))).toBe(true);
    expect(close).toHaveBeenCalledOnce();
  });

  it('Ctrl+N and Ctrl+S go to the active screen and do nothing without a handler', () => {
    const { map } = shortcuts();
    const unhandled = key({ key: 's', ctrlKey: true });
    expect(map.handle(unhandled)).toBe(true);
    expect(unhandled.preventDefault).toHaveBeenCalled();

    const save = vi.fn();
    const create = vi.fn();
    const release = map.register({ save, create });
    map.handle(key({ key: 's', ctrlKey: true }));
    map.handle(key({ key: 'n', ctrlKey: true }));
    expect(save).toHaveBeenCalledOnce();
    expect(create).toHaveBeenCalledOnce();
    release();
    map.handle(key({ key: 's', ctrlKey: true }));
    expect(save).toHaveBeenCalledOnce();
  });

  it('the latest screen wins until it is released', () => {
    const { map } = shortcuts();
    const first = vi.fn();
    const second = vi.fn();
    map.register({ save: first });
    const release = map.register({ save: second });
    map.handle(key({ key: 's', ctrlKey: true }));
    release();
    map.handle(key({ key: 's', ctrlKey: true }));
    expect(second).toHaveBeenCalledOnce();
    expect(first).toHaveBeenCalledOnce();
  });

  it('ignores keys during IME composition and plain typing', () => {
    const { map, search, close } = shortcuts();
    expect(map.handle(key({ key: 'k', ctrlKey: true, isComposing: true }))).toBe(false);
    expect(map.handle(key({ key: 'Escape', isComposing: true }))).toBe(false);
    expect(map.handle(key({ key: 'k' }))).toBe(false);
    expect(map.handle(key({ key: 'k', ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(search).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('accepts Cmd on macOS for Ctrl shortcuts', () => {
    const { map, search } = shortcuts();
    map.handle(key({ key: 'K', metaKey: true }));
    expect(search).toHaveBeenCalledOnce();
  });

  it('lists the shortcuts for the help panel', () => {
    expect(ShortcutMap.help.map((entry) => entry.keys)).toEqual([
      'Ctrl+K',
      'Ctrl+N',
      'Ctrl+S',
      'Esc',
      'Alt+1 to Alt+9',
    ]);
  });
});
