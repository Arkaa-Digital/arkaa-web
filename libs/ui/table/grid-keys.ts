type Keys = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/**
 * Selection keys on a focused grid row (standard 04 §5): Ctrl+A (Cmd+A) selects the page in a
 * multi-select grid; Escape clears the selection when there is one, so an Escape with nothing
 * selected still reaches the drawer or dialog around the grid.
 */
export function gridSelectionKey(
  event: Keys,
  grid: { multi: boolean; hasSelection: boolean },
): 'select-page' | 'clear' | null {
  if (event.altKey || event.shiftKey) return null;
  const command = event.ctrlKey || event.metaKey;
  if (command && event.key.toLowerCase() === 'a') return grid.multi ? 'select-page' : null;
  if (!command && event.key === 'Escape') return grid.hasSelection ? 'clear' : null;
  return null;
}
