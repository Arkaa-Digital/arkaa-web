import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  computed,
  effect,
  inject,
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
import { isSaveShortcut, primarySubmit } from './drawer-keys';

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
 * Ctrl+S (Cmd+S) presses the footer's enabled primary Save, the last submit button.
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
      (input)="edited = true"
      (change)="edited = true"
      (mousedown)="pressed($event)"
      (close)="whenClosed()"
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
        <footer #footer class="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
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
  private readonly confirmation = viewChild.required(ConfirmDialog);
  private readonly footer = viewChild.required<ElementRef<HTMLElement>>('footer');
  private readonly destroyRef = inject(DestroyRef);
  private lastField: HTMLElement | null = null;
  private opener: HTMLElement | null = null;
  private pressedOnScrim = false;
  /** Any typing or choice inside counts as unsaved, also on screens that bind no `dirty`. */
  protected edited = false;

  constructor() {
    // The scrim has no keyboard counterpart of its own (Escape is it), so it listens directly.
    let listening = false;
    effect(() => {
      const element = this.dialog().nativeElement;
      if (listening) return;
      listening = true;
      element.addEventListener('click', (event) => this.outside(event));
      element.addEventListener('keydown', (event) => this.saveKey(event));
      // Escape is read on the window after fields and their popups (select list, calendar) had
      // it, so closing a popup never closes the drawer too.
      const view = element.ownerDocument.defaultView;
      const onKey = (event: KeyboardEvent) => this.escapeKey(event);
      view?.addEventListener('keydown', onKey);
      this.destroyRef.onDestroy(() => view?.removeEventListener('keydown', onKey));
    });
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) {
        this.lastField = null;
        this.edited = false;
        const active = dialog.ownerDocument.activeElement;
        this.opener = active instanceof HTMLElement ? active : null;
        dialog.showModal();
      }
      if (!this.open() && dialog.open) dialog.close();
    });
  }

  /**
   * Close unless there are unsaved changes, which are confirmed first. The question is opened on
   * the confirmation itself as well: when it was closed and is asked again before the next render
   * (two quick Escapes), the bound value reads unchanged and would not reopen it.
   */
  requestClose() {
    if (this.asking()) return;
    if (this.dirty() || this.edited) {
      this.asking.set(true);
      this.confirmation().open.set(true);
    } else this.open.set(false);
  }

  /**
   * Escape is taken at the key press, before the browser's own close request: the browser stops
   * letting a page cancel that request after repeated presses, which would drop typed input.
   * While the confirmation is open, its own Escape handling closes it.
   */
  protected escapeKey(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || this.asking() || !this.open()) return;
    const dialog = this.dialog().nativeElement;
    const open = dialog.ownerDocument.querySelectorAll('dialog[open]');
    if (open.item(open.length - 1) !== dialog) return;
    event.preventDefault();
    this.requestClose();
  }

  /**
   * Ctrl+S in the topmost open drawer saves like a click on Save. It is read on the drawer, before
   * the shell's shortcuts on the document, which leave a handled shortcut alone.
   */
  protected saveKey(event: KeyboardEvent) {
    if (!isSaveShortcut(event) || event.defaultPrevented || !this.open()) return;
    const dialog = this.dialog().nativeElement;
    const open = dialog.ownerDocument.querySelectorAll('dialog[open]');
    if (open.item(open.length - 1) !== dialog) return;
    // The browser's "Save page" dialog never opens over a drawer, even when Save is disabled.
    event.preventDefault();
    if (this.asking()) return;
    const buttons = Array.from(this.footer().nativeElement.querySelectorAll('button'));
    primarySubmit(buttons)?.click();
  }

  protected escape(event: Event) {
    event.preventDefault();
    this.requestClose();
  }

  /**
   * A click on the dialog element itself is a click on the scrim outside the panel; it counts only
   * when it also started there, so dragging a text selection out of a field closes nothing.
   */
  protected outside(event: MouseEvent) {
    const onScrim = event.target === this.dialog().nativeElement;
    if (onScrim && this.pressedOnScrim) this.requestClose();
    this.pressedOnScrim = false;
  }

  protected pressed(event: MouseEvent) {
    this.pressedOnScrim = event.target === this.dialog().nativeElement;
  }

  protected remember(event: FocusEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.matches?.('input, select, textarea, [role="combobox"]')) this.lastField = target;
  }

  protected discard() {
    this.open.set(false);
  }

  protected whenClosed() {
    this.open.set(false);
    this.closed.emit();
    // A confirmation inside can hand focus back into the closed drawer; the opener gets it.
    const opener = this.opener;
    setTimeout(() => {
      const active = opener?.ownerDocument.activeElement;
      if (opener?.isConnected && (!active || active === opener.ownerDocument.body)) opener.focus();
    });
  }

  protected keepEditing() {
    const field = this.lastField;
    queueMicrotask(() => field?.focus());
  }
}
