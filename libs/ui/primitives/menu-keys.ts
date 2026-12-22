export interface MenuKeyItem {
  label: string;
  disabled?: boolean;
}

function step(from: number, delta: number, items: readonly MenuKeyItem[]): number | null {
  const count = items.length;
  for (let i = 1; i <= count; i++) {
    const index = (((from + delta * i) % count) + count) % count;
    if (!items[index]?.disabled) return index;
  }
  return null;
}

/** Index after a key press in a vertical menu (WAI-ARIA menu); skips disabled items, null if not handled. */
export function menuIndex(
  key: string,
  current: number,
  items: readonly MenuKeyItem[],
): number | null {
  if (!items.some((item) => !item.disabled)) return null;
  switch (key) {
    case 'ArrowDown':
      return step(current, 1, items);
    case 'ArrowUp':
      return step(current, -1, items);
    case 'Home':
      return step(-1, 1, items);
    case 'End':
      return step(items.length, -1, items);
    default:
      return null;
  }
}

/** Next enabled item after `current` whose label starts with the typed character. */
export function typeahead(
  key: string,
  current: number,
  items: readonly MenuKeyItem[],
): number | null {
  if (key.length !== 1) return null;
  const letter = key.toLocaleLowerCase();
  const count = items.length;
  for (let i = 1; i <= count; i++) {
    const index = (current + i) % count;
    const item = items[index];
    if (item && !item.disabled && item.label.toLocaleLowerCase().startsWith(letter)) return index;
  }
  return null;
}
