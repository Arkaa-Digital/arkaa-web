import { describe, expect, it } from 'vitest';
import { opensOnRowClick } from './grid-rows';

/** A click target whose `closest` finds a control for the listed selectors only. */
const target = (control: string | null) => ({
  closest: (selector: string) =>
    control && selector.split(',').some((part) => part.trim() === control) ? {} : null,
});

describe('row click (standard 04 §5: clicking the row opens the record)', () => {
  it('opens from a plain cell', () => {
    expect(opensOnRowClick(target(null), '')).toBe(true);
  });

  it('never opens from a control inside the row', () => {
    for (const control of [
      'button',
      'a',
      'input',
      'select',
      'textarea',
      'label',
      '[role="menu"]',
      '[role="menuitem"]',
      '[role="switch"]',
      '[role="separator"]',
    ]) {
      expect(opensOnRowClick(target(control), '')).toBe(false);
    }
  });

  it('does not open when the user was selecting text in the row', () => {
    expect(opensOnRowClick(target(null), 'Asha')).toBe(false);
  });

  it('does not open without a target element', () => {
    expect(opensOnRowClick(null, '')).toBe(false);
  });
});
