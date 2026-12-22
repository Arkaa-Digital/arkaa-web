import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** On/off switch (WAI-ARIA switch). The label is the accessible name: `<arkaa-switch label="…" />`. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-switch',
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      role="switch"
      class="relative h-[22px] w-10 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
      [class.bg-primary]="checked()"
      [class.bg-border-strong]="!checked()"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    >
      <span
        aria-hidden="true"
        class="absolute top-[3px] size-4 rounded-full bg-surface transition-[left]"
        [class.left-[21px]]="checked()"
        [class.left-[3px]]="!checked()"
      ></span>
    </button>
  `,
})
export class Switch {
  readonly label = input.required<string>();
  readonly checked = model(false);
  readonly disabled = input(false);
}
