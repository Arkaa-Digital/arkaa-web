export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
  /** True when the toast offers Undo. */
  undo?: boolean;
}

/** Standard 04 §6: success 4 s, warning 6 s, errors until closed; Undo stays 8 s. */
const SHOWN_FOR: Record<ToastTone, number | null> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: null,
};
export const UNDO_WINDOW = 8000;

/** Visible toasts: newest last, oldest dropped beyond `max`. Errors stay until dismissed. */
export class ToastQueue {
  private next = 1;
  items: Toast[] = [];

  constructor(private readonly max = 3) {}

  push(tone: ToastTone, text: string, undo = false): Toast {
    const toast: Toast = undo
      ? { id: this.next++, tone, text, undo }
      : { id: this.next++, tone, text };
    this.items = [...this.items, toast].slice(-this.max);
    return toast;
  }

  dismiss(id: number) {
    this.items = this.items.filter((toast) => toast.id !== id);
  }

  /** Milliseconds before a toast hides itself; null for errors, which wait for the user. */
  static timeout(tone: ToastTone, undo = false): number | null {
    const shown = SHOWN_FOR[tone];
    return shown === null ? null : undo ? UNDO_WINDOW : shown;
  }
}
