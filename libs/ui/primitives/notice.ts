import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './icon';

/** Highlighted notice inside a form or drawer (DOC-007 12b, 12d): an icon, a bold line and detail. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-notice',
  imports: [Icon],
  template: `
    <div
      class="flex gap-2.5 rounded-card border-l-4 border-accent bg-accent-soft px-3.5 py-3 text-body"
      [attr.role]="role()"
    >
      <arkaa-icon name="info" [size]="20" class="shrink-0 text-accent-text" />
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
}
