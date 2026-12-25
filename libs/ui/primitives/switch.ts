import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/**
 * On/off switch (WAI-ARIA switch), 32 x 18 px, only for settings that apply immediately; fields
 * saved with a form use a checkbox (standard 04 §4). The label is the accessible name:
 * `<arkaa-switch label="…" />`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-switch',
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      role="switch"
      class="relative h-[18px] w-8 shrink-0 rounded-full transition-colors duration-(--motion-fast) ease-(--ease-standard) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
      [class.bg-primary]="checked()"
      [class.bg-text-subtle]="!checked()"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    >
      <span
        aria-hidden="true"
        class="absolute top-0.5 left-0.5 size-3.5 rounded-full bg-surface transition-transform duration-(--motion-fast) ease-(--ease-standard)"
        [class]="checked() ? 'translate-x-3.5' : 'translate-x-0'"
      ></span>
    </button>
  `,
})
export class Switch {
  readonly label = input.required<string>();
  readonly checked = model(false);
  readonly disabled = input(false);
}
