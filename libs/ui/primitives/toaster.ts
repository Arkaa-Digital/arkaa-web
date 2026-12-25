import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { Button } from './button';
import { Icon } from './icon';
import { type Toast, ToastQueue, type ToastTone, UNDO_WINDOW } from './toast-queue';

export interface ToastOptions {
  /** Offers Undo for 8 seconds; the callback runs at most once. */
  undo?: () => void;
}

/**
 * Shows short confirmations: `inject(Toasts).show('success', 'User saved')`. After a reversible
 * action pass `{ undo }`: `show('success', 'Ward 3B deactivated', { undo: () => reactivate() })`.
 */
@Injectable({ providedIn: 'root' })
export class Toasts {
  private readonly queue = new ToastQueue();
  private readonly undos = new Map<number, () => void>();
  readonly items = signal<Toast[]>([]);

  show(tone: ToastTone, text: string, options: ToastOptions = {}): Toast {
    const toast = this.queue.push(tone, text, !!options.undo);
    if (options.undo) this.undos.set(toast.id, options.undo);
    this.sync();
    const timeout = ToastQueue.timeout(tone, !!options.undo);
    if (timeout !== null) setTimeout(() => this.dismiss(toast.id), timeout);
    // An error toast stays until closed, but its Undo still ends after 8 s.
    if (options.undo && timeout === null) setTimeout(() => this.expireUndo(toast.id), UNDO_WINDOW);
    return toast;
  }

  /** Runs the toast's Undo once and closes it; nothing happens once the window has passed. */
  undo(id: number) {
    const run = this.undos.get(id);
    this.dismiss(id);
    run?.();
  }

  private expireUndo(id: number) {
    this.undos.delete(id);
    this.queue.items = this.queue.items.map((t) => (t.id === id ? { ...t, undo: false } : t));
    this.sync();
  }

  dismiss(id: number) {
    this.undos.delete(id);
    this.queue.dismiss(id);
    this.sync();
  }

  private sync() {
    // Toasts pushed out by newer ones (at most 3 visible) lose their Undo too.
    const shown = new Set(this.queue.items.map((toast) => toast.id));
    for (const id of this.undos.keys()) if (!shown.has(id)) this.undos.delete(id);
    this.items.set(this.queue.items);
  }
}

/** Toast region; place once in the app shell. Errors are announced assertively. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-toaster',
  imports: [Button, Icon],
  template: `
    <div class="fixed right-4 bottom-4 z-50 grid w-80 max-w-[calc(100vw-2rem)] gap-2">
      @for (toast of toasts.items(); track toast.id) {
        <div
          [attr.role]="toast.tone === 'error' ? 'alert' : 'status'"
          class="flex items-center gap-2 rounded-card border border-l-4 border-border bg-surface py-2 pr-2 pl-3 text-body shadow-raised transition-[opacity,translate] duration-(--motion-base) ease-(--ease-entrance) starting:translate-y-1 starting:opacity-0"
          [class.border-l-success]="toast.tone === 'success'"
          [class.border-l-info]="toast.tone === 'info'"
          [class.border-l-warning]="toast.tone === 'warning'"
          [class.border-l-error]="toast.tone === 'error'"
        >
          <p class="m-0 flex-1">{{ toast.text }}</p>
          @if (toast.undo) {
            <button
              arkaaButton
              variant="tertiary"
              size="compact"
              type="button"
              (click)="toasts.undo(toast.id)"
            >
              Undo
            </button>
          }
          <button
            arkaaButton
            variant="ghost"
            size="compact"
            type="button"
            [iconOnly]="true"
            label="Dismiss"
            (click)="toasts.dismiss(toast.id)"
          >
            <arkaa-icon name="close" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
})
export class Toaster {
  protected readonly toasts = inject(Toasts);
}
