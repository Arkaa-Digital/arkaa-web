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
      (cancel)="escape($event)"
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
  /**
   * Closes this component made itself; their close events arrive later and are not news. One that
   * arrives after the question was asked again must not close the new question.
   */
  private expectedCloses = 0;
  protected readonly id = `arkaa-confirm-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // Read on the dialog itself (the native modal holds focus), before any host listens on window.
    let listening = false;
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (listening) return;
      listening = true;
      dialog.addEventListener('keydown', (event) => this.escapeKey(event));
    });
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) dialog.showModal();
      if (!this.open() && dialog.open) this.closeHere();
    });
  }

  protected cancel() {
    this.open.set(false);
    this.closeHere();
    this.cancelled.emit();
  }

  protected confirm() {
    this.open.set(false);
    this.closeHere();
    this.confirmed.emit();
  }

  /** Closes the native dialog now, so a host asking again straight away sees it closed. */
  private closeHere() {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) return;
    this.expectedCloses++;
    dialog.close();
  }

  /**
   * Escape is taken at the key press and closes at once, rather than through the browser's close
   * request and its later close event: the browser stops raising that request after repeated
   * presses, and a host that reads the next Escape straight away (the drawer asking again) has to
   * see the confirmation closed.
   */
  protected escapeKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.defaultPrevented) this.escape(event);
  }

  protected escape(event: Event) {
    event.preventDefault();
    if (!this.dialog().nativeElement.open) return;
    this.open.set(false);
    this.closeHere();
    this.cancelled.emit();
  }

  /** A close the browser made on its own (a close request this page could not stop) cancels. */
  protected closedNatively() {
    if (this.expectedCloses > 0) {
      this.expectedCloses--;
      return;
    }
    this.open.set(false);
    this.cancelled.emit();
  }
}
