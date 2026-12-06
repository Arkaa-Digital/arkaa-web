import { describe, expect, it, vi } from 'vitest';
import { ShellShortcuts } from './shell-shortcuts';

const key = (k: string) => ({
  key: k,
  code: `Key${k.toUpperCase()}`,
  ctrlKey: true,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  preventDefault: vi.fn(),
});

const actions = () => ({ focusSearch: vi.fn(), openSection: vi.fn(), closeDrawer: vi.fn() });

describe('ShellShortcuts', () => {
  it('dispatches Ctrl+S to a screen registered after the shell attached', () => {
    const shortcuts = new ShellShortcuts();
    const map = shortcuts.attach(actions());
    const save = vi.fn();
    shortcuts.register({ save });
    map.handle(key('s'));
    expect(save).toHaveBeenCalledOnce();
  });

  it('keeps a screen registered before the shell attached', () => {
    const shortcuts = new ShellShortcuts();
    const create = vi.fn();
    shortcuts.register({ create });
    shortcuts.attach(actions()).handle(key('n'));
    expect(create).toHaveBeenCalledOnce();
  });

  it('drops a screen released before the shell attached', () => {
    const shortcuts = new ShellShortcuts();
    const create = vi.fn();
    shortcuts.register({ create })();
    const event = key('n');
    shortcuts.attach(actions()).handle(event);
    expect(create).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
