/**
 * Keyboard shortcuts of the side drawer (standard 04 §6): Ctrl+S (Cmd+S on a Mac) saves the open
 * Add or Edit form instead of opening the browser's "Save page" dialog.
 */

/** Ctrl+S or Cmd+S without Shift or Alt; a held key repeats nothing, so one press saves once. */
export function isSaveShortcut(event: KeyboardEvent): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    event.key.toLowerCase() === 's'
  );
}

/** What the shortcut needs to know of a footer button. */
export interface FooterButton {
  type: string;
  disabled: boolean;
}

/**
 * The footer button the shortcut presses: the primary Save, which the drawer footer places last
 * (after Cancel and "Save and add another"). A disabled Save (still saving, or nothing changed)
 * is never pressed, so the shortcut cannot send a form twice or bypass the screen's rules.
 */
export function primarySubmit<T extends FooterButton>(buttons: readonly T[]): T | null {
  const submits = buttons.filter((button) => button.type === 'submit');
  const primary = submits[submits.length - 1];
  return primary && !primary.disabled ? primary : null;
}
