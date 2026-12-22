import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Button } from '../primitives/button';

/**
 * Sticky Save/Cancel bar at the bottom of a form page. It says when there are unsaved changes and
 * keeps Save disabled while saving so a second click cannot send the form twice.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-save-bar',
  imports: [Button],
  host: {
    class:
      'sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border ' +
      'bg-surface px-4 py-3',
  },
  template: `
    <p class="m-0 mr-auto text-caption text-text-muted" aria-live="polite">
      @if (saving()) {
        Saving…
      } @else if (dirty()) {
        You have unsaved changes
      }
    </p>
    <button
      arkaaButton
      variant="secondary"
      type="button"
      [disabled]="saving()"
      (click)="cancelled.emit()"
    >
      {{ cancelLabel() }}
    </button>
    <button
      arkaaButton
      [type]="form() ? 'submit' : 'button'"
      [attr.form]="form() || null"
      [disabled]="saving() || !dirty()"
      (click)="form() || save.emit()"
    >
      {{ saveLabel() }}
    </button>
  `,
})
export class SaveBar {
  readonly dirty = input(false);
  readonly saving = input(false);
  readonly saveLabel = input('Save');
  readonly cancelLabel = input('Cancel');
  /** Id of the form the Save button submits (then handle ngSubmit); without it Save emits `save`. */
  readonly form = input<string>();
  readonly save = output<void>();
  readonly cancelled = output<void>();
}
