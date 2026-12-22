import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { Button } from './button';
import { type Toast, ToastQueue, type ToastTone } from './toast-queue';

/** Shows short confirmations: `inject(Toasts).show('success', 'User saved')`. */
@Injectable({ providedIn: 'root' })
export class Toasts {
  private readonly queue = new ToastQueue();
  readonly items = signal<Toast[]>([]);

  show(tone: ToastTone, text: string) {
    const toast = this.queue.push(tone, text);
    this.items.set(this.queue.items);
    const timeout = ToastQueue.timeout(tone);
    if (timeout !== null) setTimeout(() => this.dismiss(toast.id), timeout);
  }

  dismiss(id: number) {
    this.queue.dismiss(id);
    this.items.set(this.queue.items);
  }
}

/** Toast region; place once in the app shell. Errors are announced assertively. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-toaster',
  imports: [Button],
  template: `
    <div class="fixed right-4 bottom-4 z-50 grid w-80 max-w-[calc(100vw-2rem)] gap-2">
      @for (toast of toasts.items(); track toast.id) {
        <div
          [attr.role]="toast.tone === 'error' ? 'alert' : 'status'"
          class="flex items-start gap-2 rounded-card border border-border bg-surface p-3 text-body shadow-lg"
          [class.border-l-4]="true"
          [class.border-l-success]="toast.tone === 'success'"
          [class.border-l-info]="toast.tone === 'info'"
          [class.border-l-warning]="toast.tone === 'warning'"
          [class.border-l-error]="toast.tone === 'error'"
        >
          <p class="m-0 flex-1">{{ toast.text }}</p>
          <button
            arkaaButton
            variant="ghost"
            size="compact"
            type="button"
            [iconOnly]="true"
            label="Dismiss"
            (click)="toasts.dismiss(toast.id)"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      }
    </div>
  `,
})
export class Toaster {
  protected readonly toasts = inject(Toasts);
}
