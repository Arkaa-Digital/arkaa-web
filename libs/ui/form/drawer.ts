import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  effect,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Button } from '../primitives/button';
import { ConfirmDialog } from '../primitives/confirm-dialog';
import { Icon } from '../primitives/icon';
import { DRAWER_MOTION } from '../primitives/motion';

let nextId = 0;

const WIDTH = {
  wide: 'max-w-[720px]',
  standard: 'max-w-[560px]',
  narrow: 'max-w-[440px]',
} as const;

/**
 * Side drawer (standard 04 §6, DOC-007 12b, 04c) below the top bar on the native modal dialog:
 * focus stays inside and returns to the opener when it closes. It slides in from the right over
 * 200 ms (none under reduced motion). Escape, the close button and a click outside close it;
 * while `dirty`, they ask "Discard changes?" first, and Keep editing returns to the last field.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-drawer',
  imports: [Button, Icon, ConfirmDialog],
  template: `
    <dialog
      #dialog
      class="mt-(--size-topbar) mr-0 mb-0 ml-auto h-[calc(100dvh-var(--size-topbar))] max-h-none w-full border-l border-border bg-surface p-0 text-text shadow-overlay backdrop:top-(--size-topbar)"
      [class]="classes()"
      [attr.aria-labelledby]="id"
      (cancel)="escape($event)"
      (focusin)="remember($event)"
      (close)="open.set(false); closed.emit()"
    >
      <div class="flex h-full flex-col">
        <header class="flex items-center gap-4 border-b border-border px-4 py-3">
          <h2 [id]="id" class="text-section font-semibold">{{ title() }}</h2>
          <button
            arkaaButton
            variant="ghost"
            type="button"
            class="ml-auto"
            [iconOnly]="true"
            label="Close"
            (click)="requestClose()"
          >
            <arkaa-icon name="close" />
          </button>
        </header>
        <div class="flex-1 overflow-y-auto p-4"><ng-content /></div>
        <footer class="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
          <ng-content select="[drawer-actions]" />
        </footer>
      </div>
      <arkaa-confirm-dialog
        title="Discard changes?"
        [message]="'Your changes in ' + title() + ' are not saved.'"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        [destructive]="true"
        [(open)]="asking"
        (confirmed)="discard()"
        (cancelled)="keepEditing()"
      />
    </dialog>
  `,
})
export class Drawer {
  readonly title = input.required<string>();
  /** Wide (720 px, forms with sections) by default; standard 560 px; narrow 440 px (DOC-007 09c). */
  readonly width = input<keyof typeof WIDTH>('wide');
  /** Unsaved input: closing asks first. */
  readonly dirty = input(false);
  readonly open = model(false);
  readonly closed = output<void>();
  protected readonly id = `arkaa-drawer-${nextId++}`;
  protected readonly asking = signal(false);
  protected readonly classes = computed(() => `${DRAWER_MOTION} ${WIDTH[this.width()]}`);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private lastField: HTMLElement | null = null;

  constructor() {
    // The scrim has no keyboard counterpart of its own (Escape is it), so it listens directly.
    let listening = false;
    effect(() => {
      const element = this.dialog().nativeElement;
      if (listening) return;
      listening = true;
      element.addEventListener('click', (event) => this.outside(event));
    });
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) {
        this.lastField = null;
        dialog.showModal();
      }
      if (!this.open() && dialog.open) dialog.close();
    });
  }

  /** Close unless there are unsaved changes, which are confirmed first. */
  requestClose() {
    if (this.asking()) return;
    if (this.dirty()) this.asking.set(true);
    else this.open.set(false);
  }

  protected escape(event: Event) {
    event.preventDefault();
    this.requestClose();
  }

  /** A click on the dialog element itself is a click on the scrim outside the panel. */
  protected outside(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.requestClose();
  }

  protected remember(event: FocusEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.matches?.('input, select, textarea, [role="combobox"]')) this.lastField = target;
  }

  protected discard() {
    this.open.set(false);
  }

  protected keepEditing() {
    const field = this.lastField;
    queueMicrotask(() => field?.focus());
  }
}
