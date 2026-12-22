import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { badgeText } from './variants';

/** Count badge for tabs, filter chips and menu items; hidden at zero. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-badge',
  template: `
    @if (text(); as value) {
      <span
        class="inline-flex min-w-5 items-center justify-center rounded-full bg-accent-soft px-1.5 text-caption font-semibold tabular-nums text-accent-text"
        [attr.aria-label]="label() ? value + ' ' + label() : null"
        >{{ value }}</span
      >
    }
  `,
})
export class Badge {
  readonly count = input.required<number>();
  readonly max = input(99);
  /** What is counted, read after the number by screen readers ("3 pending"). */
  readonly label = input<string>();
  protected readonly text = computed(() => badgeText(this.count(), this.max()));
}
