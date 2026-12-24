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
import { Icon } from '../primitives/icon';

let nextId = 0;

/** Side drawer (DOC-007 12b, 04c) below the top bar, 720 px wide, on the native modal dialog: focus stays inside, Esc closes, focus returns to the opener. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-drawer',
  imports: [Button, Icon],
  template: `
    <dialog
      #dialog
      class="mt-14 mr-0 mb-0 ml-auto h-[calc(100dvh-3.5rem)] max-h-none w-full border-l border-border bg-surface p-0 text-text backdrop:top-14 backdrop:bg-black/40"
      [class.max-w-[720px]]="width() === 'wide'"
      [class.max-w-[440px]]="width() === 'narrow'"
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
            [iconOnly]="true"
            label="Close"
            (click)="open.set(false)"
          >
            <arkaa-icon name="close" />
          </button>
        </header>
        <div class="flex-1 overflow-y-auto p-4"><ng-content /></div>
        <footer class="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
          <ng-content select="[drawer-actions]" />
        </footer>
      </div>
    </dialog>
  `,
})
export class Drawer {
  readonly title = input.required<string>();
  /** Narrow (440 px) for short forms such as DOC-007 09c; wide (720 px) by default. */
  readonly width = input<'wide' | 'narrow'>('wide');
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
