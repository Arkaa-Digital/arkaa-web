import { describe, expect, it } from 'vitest';
import { isSaveShortcut, primarySubmit } from './drawer-keys';

const key = (init: Partial<KeyboardEvent>) =>
  ({
    key: 's',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    ...init,
  }) as KeyboardEvent;

describe('drawer save shortcut', () => {
  it('saves on Ctrl+S and on Cmd+S, in either case', () => {
    expect(isSaveShortcut(key({ ctrlKey: true }))).toBe(true);
    expect(isSaveShortcut(key({ metaKey: true }))).toBe(true);
    expect(isSaveShortcut(key({ ctrlKey: true, key: 'S' }))).toBe(true);
  });

  it('ignores S alone, other keys and other modifier combinations', () => {
    expect(isSaveShortcut(key({}))).toBe(false);
    expect(isSaveShortcut(key({ ctrlKey: true, key: 'd' }))).toBe(false);
    expect(isSaveShortcut(key({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isSaveShortcut(key({ ctrlKey: true, altKey: true }))).toBe(false);
  });

  it('ignores a held key, so one press saves once', () => {
    expect(isSaveShortcut(key({ ctrlKey: true, repeat: true }))).toBe(false);
  });
});

describe('drawer save target', () => {
  const button = (type: string, disabled = false) => ({ type, disabled });

  it('presses the last submit button of the footer, the primary Save', () => {
    const another = button('submit');
    const save = button('submit');
    expect(primarySubmit([button('button'), another, save])).toBe(save);
  });

  it('presses nothing while Save is disabled or when the footer has no submit button', () => {
    expect(primarySubmit([button('button'), button('submit'), button('submit', true)])).toBeNull();
    expect(primarySubmit([button('button')])).toBeNull();
    expect(primarySubmit([])).toBeNull();
  });
});
