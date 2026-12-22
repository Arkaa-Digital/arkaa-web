export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
}

/** Visible toasts: newest last, oldest dropped beyond `max`. Errors stay until dismissed. */
export class ToastQueue {
  private next = 1;
  items: Toast[] = [];

  constructor(private readonly max = 3) {}

  push(tone: ToastTone, text: string): Toast {
    const toast = { id: this.next++, tone, text };
    this.items = [...this.items, toast].slice(-this.max);
    return toast;
  }

  dismiss(id: number) {
    this.items = this.items.filter((toast) => toast.id !== id);
  }

  /** Milliseconds before a toast hides itself; null for errors, which wait for the user. */
  static timeout(tone: ToastTone): number | null {
    return tone === 'error' ? null : 5000;
  }
}
