import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  effect,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { Button } from './button';
import { DIALOG_MOTION } from './motion';

let nextId = 0;

/**
 * Confirmation on the native modal dialog (focus trapped, Esc cancels). Focus starts on Cancel so
 * Enter never confirms a destructive action by accident.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-confirm-dialog',
  imports: [Button],
  template: `
    <dialog
      #dialog
      class="m-auto w-full max-w-md rounded-dialog border border-border bg-surface p-0 text-text shadow-overlay"
      [class]="motion"
      [attr.aria-labelledby]="id + '-title'"
      [attr.aria-describedby]="id + '-text'"
      (close)="closedNatively()"
    >
      <div class="grid gap-3 p-5">
        <h2 [id]="id + '-title'" class="m-0 text-section font-semibold">{{ title() }}</h2>
        <p [id]="id + '-text'" class="m-0 text-body text-text-muted">{{ message() }}</p>
        <div class="flex justify-end gap-2 pt-2">
          <button arkaaButton variant="secondary" type="button" autofocus (click)="cancel()">
            {{ cancelLabel() }}
          </button>
          <button
            arkaaButton
            [variant]="destructive() ? 'danger' : 'primary'"
            type="button"
            (click)="confirm()"
          >
            {{ confirmLabel() }}
          </button>
        </div>
      </div>
    </dialog>
  `,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly destructive = input(false);
  readonly open = model(false);
  readonly confirmed = output<void>();
  /** Cancel, Escape or the dialog closing any way but Confirm. */
  readonly cancelled = output<void>();
  protected readonly motion = DIALOG_MOTION;
  private confirming = false;
  protected readonly id = `arkaa-confirm-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) dialog.showModal();
      if (!this.open() && dialog.open) dialog.close();
    });
  }

  protected cancel() {
    this.open.set(false);
  }

  protected confirm() {
    this.confirming = true;
    this.open.set(false);
    this.confirmed.emit();
  }

  protected closedNatively() {
    this.open.set(false);
    if (!this.confirming) this.cancelled.emit();
    this.confirming = false;
  }
}
