import { describe, expect, it } from 'vitest';
import { menuIndex, typeahead } from './menu-keys';

const items = [
  { label: 'Edit', disabled: false },
  { label: 'Deactivate', disabled: true },
  { label: 'Delete', disabled: false },
];

describe('menu keys', () => {
  it('moves down and up past disabled items and wraps', () => {
    expect(menuIndex('ArrowDown', 0, items)).toBe(2);
    expect(menuIndex('ArrowDown', 2, items)).toBe(0);
    expect(menuIndex('ArrowUp', 0, items)).toBe(2);
    expect(menuIndex('ArrowUp', 2, items)).toBe(0);
  });

  it('jumps to the first and last enabled item', () => {
    const tail = [...items, { label: 'Archive', disabled: true }];
    expect(menuIndex('Home', 2, tail)).toBe(0);
    expect(menuIndex('End', 0, tail)).toBe(2);
  });

  it('ignores other keys and menus with nothing enabled', () => {
    expect(menuIndex('Tab', 0, items)).toBeNull();
    expect(menuIndex('ArrowDown', 0, [{ label: 'Off', disabled: true }])).toBeNull();
  });

  it('finds the next enabled item that starts with the typed letter', () => {
    expect(typeahead('d', 0, items)).toBe(2);
    expect(typeahead('E', 2, items)).toBe(0);
    expect(typeahead('x', 0, items)).toBeNull();
    expect(typeahead('Shift', 0, items)).toBeNull();
  });
});
