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

import { Button } from '../primitives/button';

let nextId = 0;

/** Side drawer on the native modal dialog: focus stays inside, Esc closes, focus returns to the opener. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-drawer',
  imports: [Button],
  template: `
    <dialog
      #dialog
      class="ml-auto h-dvh max-h-none w-full max-w-2xl bg-surface p-0 text-text backdrop:bg-black/40"
      [attr.aria-labelledby]="id"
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
            (click)="open.set(false)"
          >
            Close
          </button>
        </header>
        <div class="flex-1 overflow-y-auto p-4"><ng-content /></div>
        <footer class="flex justify-end gap-2 border-t border-border px-4 py-3">
          <ng-content select="[drawer-actions]" />
        </footer>
      </div>
    </dialog>
  `,
})
export class Drawer {
  readonly title = input.required<string>();
  readonly open = model(false);
  readonly closed = output<void>();
  protected readonly id = `arkaa-drawer-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) dialog.showModal();
      if (!this.open() && dialog.open) dialog.close();
    });
  }
}
