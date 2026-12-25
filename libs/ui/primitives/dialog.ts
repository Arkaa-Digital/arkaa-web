import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  effect,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { Button } from './button';
import { Icon } from './icon';
import { DIALOG_MOTION } from './motion';

let nextId = 0;

/**
 * Centred dialog for a lookup or choice (DOC-007 12e), up to 880 px wide and full screen on phones,
 * on the native modal dialog: focus stays inside, Esc closes, focus returns to the opener.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-dialog',
  imports: [Button, Icon],
  template: `
    <dialog
      #dialog
      class="m-auto max-h-[calc(100dvh-2rem)] max-w-none rounded-dialog border border-border bg-surface p-0 text-text shadow-overlay max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:rounded-none max-sm:border-0"
      [class]="classes()"
      [attr.aria-labelledby]="id"
      (close)="open.set(false); closed.emit()"
    >
      <div class="flex max-h-[calc(100dvh-2rem)] flex-col max-sm:max-h-dvh">
        <header class="flex items-center gap-4 border-b border-border p-4">
          <h2 [id]="id" class="m-0 flex-1 text-[18px] font-semibold">{{ title() }}</h2>
          <button
            arkaaButton
            variant="ghost"
            type="button"
            [iconOnly]="true"
            label="Close"
            (click)="open.set(false)"
          >
            <arkaa-icon name="close" />
          </button>
        </header>
        <div class="min-h-0 flex-1 overflow-y-auto"><ng-content /></div>
        <footer
          class="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3"
          [class.justify-end]="size() === 'narrow'"
        >
          <ng-content select="[dialog-actions]" />
        </footer>
      </div>
    </dialog>
  `,
})
export class Dialog {
  readonly title = input.required<string>();
  /** Narrow (520 px) for a short form such as a reason (12h); its actions sit at the end. */
  readonly size = input<'default' | 'narrow'>('default');
  readonly open = model(false);
  readonly closed = output<void>();
  protected readonly id = `arkaa-dialog-${nextId++}`;
  protected readonly classes = computed(
    () =>
      `${DIALOG_MOTION} ${
        this.size() === 'narrow'
          ? 'w-[min(520px,calc(100vw-2rem))]'
          : 'w-[min(880px,calc(100vw-2rem))]'
      }`,
  );
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) dialog.showModal();
      if (!this.open() && dialog.open) dialog.close();
    });
  }
}
