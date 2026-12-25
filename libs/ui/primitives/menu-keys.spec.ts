import { describe, expect, it } from 'vitest';
import { menuAlign, menuIndex, typeahead } from './menu-keys';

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

describe('menu alignment', () => {
  const trigger = { left: 16, right: 160 };

  it('keeps the preferred side when the menu fits', () => {
    expect(menuAlign('start', trigger, 176, 390)).toBe('start');
    expect(menuAlign('end', { left: 1270, right: 1416 }, 176, 1440)).toBe('end');
  });

  it('opens to the other side when the preferred one would leave the screen', () => {
    expect(menuAlign('end', trigger, 176, 390)).toBe('start');
    expect(menuAlign('start', { left: 300, right: 380 }, 176, 390)).toBe('end');
  });

  it('keeps the preferred side when neither side fits', () => {
    expect(menuAlign('end', { left: 100, right: 200 }, 380, 390)).toBe('end');
    expect(menuAlign('start', { left: 100, right: 200 }, 380, 390)).toBe('start');
  });
});
