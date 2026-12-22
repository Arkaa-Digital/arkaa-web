import { type ElementRef, type Signal, signal } from '@angular/core';

/**
 * Shared behaviour of the top-bar panels (Administration, account, notifications): the trigger
 * toggles the panel, Esc closes it and returns focus to the trigger, a click outside closes it.
 * Subclasses bind `(document:click)="outside($event)"` and `(keydown.escape)="close(true)"`.
 */
export abstract class Disclosure {
  readonly open = signal(false);
  protected abstract readonly trigger: Signal<ElementRef<HTMLElement>>;
  protected abstract readonly panel: Signal<ElementRef<HTMLElement> | undefined>;

  /** Called after the panel has rendered, e.g. to focus its first control. */
  protected opened(): void {
    return;
  }

  toggle() {
    if (this.open()) {
      this.close(false);
      return;
    }
    this.open.set(true);
    // The panel renders in the next change detection.
    setTimeout(() => this.opened());
  }

  outside(event: Event) {
    if (!this.open()) return;
    const target = event.target as Node | null;
    if (!target) return;
    const inside =
      this.trigger().nativeElement.contains(target) ||
      !!this.panel()?.nativeElement.contains(target);
    if (!inside) this.close(false);
  }

  close(returnFocus: boolean) {
    if (!this.open()) return;
    this.open.set(false);
    if (returnFocus) this.trigger().nativeElement.focus();
  }
}
