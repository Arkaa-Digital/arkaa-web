import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from './avatar-initials';

/** Initials avatar; the name is announced once by the surrounding text, so the avatar is decorative. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-avatar',
  template: `
    <span
      aria-hidden="true"
      class="inline-flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-text"
      [class.size-8]="size() === 'default'"
      [class.text-caption]="size() === 'default'"
      [class.size-6]="size() === 'compact'"
      [class.text-[10px]]="size() === 'compact'"
      >{{ letters() }}</span
    >
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input<'default' | 'compact'>('default');
  protected readonly letters = computed(() => initials(this.name()));
}
