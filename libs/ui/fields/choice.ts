import { Directive, ElementRef, inject } from '@angular/core';

const BOX =
  'size-4 shrink-0 cursor-pointer appearance-none border border-text-subtle bg-surface ' +
  'bg-center bg-no-repeat transition-[background-color,border-color] duration-(--motion-fast) ' +
  'ease-(--ease-standard) hover:border-text ' +
  'checked:border-primary checked:bg-primary hover:checked:border-primary ' +
  'disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-muted ' +
  'disabled:checked:bg-border-strong disabled:checked:border-border-strong';

/** Checkbox: 4 px radius, tick when checked, dash when indeterminate. */
export const CHECKBOX_CLASSES =
  `${BOX} rounded-[4px] checked:bg-(image:--arkaa-check-tick) ` +
  'indeterminate:border-primary indeterminate:bg-primary indeterminate:bg-(image:--arkaa-check-dash)';
/** Radio: round, dot when checked. */
export const RADIO_CLASSES = `${BOX} rounded-full checked:bg-(image:--arkaa-radio-dot)`;
/**
 * Row around a checkbox or radio and its label: the whole row is the click target, at least
 * 32 px high (standard 04 §4).
 */
export const CHOICE_ROW = 'flex min-h-8 cursor-pointer items-center gap-2 text-body text-text';

/**
 * Kit checkbox or radio on a native input: `<label class="…"><input type="checkbox" arkaaCheck />
 * Label</label>`. The native input keeps forms, keyboard and screen readers working; this only
 * draws the 16 px box.
 */
@Directive({
  selector: 'input[type=checkbox][arkaaCheck], input[type=radio][arkaaCheck]',
  host: { '[class]': 'classes' },
})
export class Check {
  protected readonly classes =
    inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement.type === 'radio'
      ? RADIO_CLASSES
      : CHECKBOX_CLASSES;
}
