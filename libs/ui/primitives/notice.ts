import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from './icon';
import type { IconName } from './icons';

export type NoticeTone = 'info' | 'success' | 'error';

const TONES: Record<NoticeTone, { box: string; icon: IconName; iconClass: string }> = {
  info: { box: 'border-accent bg-accent-soft', icon: 'info', iconClass: 'text-accent-text' },
  /** DOC-007 09c: a passed connection test. */
  success: { box: 'border-success bg-status-done', icon: 'check', iconClass: 'text-success' },
  /** DOC-007 09d: a failed connection test. */
  error: { box: 'border-error bg-accent-soft', icon: 'info', iconClass: 'text-error' },
};

/** Highlighted notice inside a form or drawer (DOC-007 12b, 12d): an icon, a bold line and detail. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-notice',
  imports: [Icon],
  template: `
    <div
      class="flex gap-2.5 rounded-card border-l-4 px-3.5 py-3 text-body"
      [class]="look().box"
      [attr.role]="role()"
    >
      <arkaa-icon [name]="look().icon" [size]="20" class="shrink-0" [class]="look().iconClass" />
      <div>
        <p class="m-0 font-semibold">{{ title() }}</p>
        <div class="mt-0.5 text-caption"><ng-content /></div>
      </div>
    </div>
  `,
})
export class Notice {
  readonly title = input.required<string>();
  /** No live region by default (the notice appears with its content); "alert" for a new problem. */
  readonly role = input<'status' | 'alert' | null>(null);
  readonly tone = input<NoticeTone>('info');
  protected readonly look = computed(() => TONES[this.tone()]);
}
