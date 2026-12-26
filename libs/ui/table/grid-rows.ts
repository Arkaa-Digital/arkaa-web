/** Controls inside a row that handle their own clicks; a click on one never opens the record. */
const ROW_CONTROLS = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  '[role="menu"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="switch"]',
  '[role="separator"]',
].join(', ');

interface ClickTarget {
  closest(selector: string): unknown;
}

/**
 * Standard 04 §5: clicking a row opens the record, except a click on a control in the row
 * (checkbox, switch, action button or menu) or the end of a text selection in the row.
 */
export function opensOnRowClick(target: ClickTarget | null, selectedText: string): boolean {
  if (!target || typeof target.closest !== 'function') return false;
  if (selectedText.trim()) return false;
  return !target.closest(ROW_CONTROLS);
}
