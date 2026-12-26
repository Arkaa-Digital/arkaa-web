import { describe, expect, it } from 'vitest';
import { gridSelectionKey } from './grid-keys';

const key = (k: string, mods: Partial<KeyboardEvent> = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods }) as Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
  >;

describe('grid selection keys (standard 04 §5)', () => {
  const multi = { multi: true, hasSelection: true };

  it('Ctrl+A or Cmd+A selects the page in a multi-select grid', () => {
    expect(gridSelectionKey(key('a', { ctrlKey: true }), multi)).toBe('select-page');
    expect(gridSelectionKey(key('A', { metaKey: true }), multi)).toBe('select-page');
    expect(gridSelectionKey(key('a', { ctrlKey: true }), { ...multi, multi: false })).toBeNull();
    expect(gridSelectionKey(key('a', { ctrlKey: true, altKey: true }), multi)).toBeNull();
    expect(gridSelectionKey(key('a'), multi)).toBeNull();
  });

  it('Escape clears the selection only when something is selected', () => {
    expect(gridSelectionKey(key('Escape'), multi)).toBe('clear');
    expect(gridSelectionKey(key('Escape'), { ...multi, hasSelection: false })).toBeNull();
    expect(gridSelectionKey(key('Escape', { shiftKey: true }), multi)).toBeNull();
  });
});
