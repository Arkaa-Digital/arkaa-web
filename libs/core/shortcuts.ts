/** Shell keyboard shortcuts (BR-SHL-06). Framework-free so screens and tests share it. */

export type ShortcutEvent = Pick<
  KeyboardEvent,
  | 'defaultPrevented'
  | 'key'
  | 'code'
  | 'ctrlKey'
  | 'metaKey'
  | 'altKey'
  | 'shiftKey'
  | 'isComposing'
  | 'preventDefault'
>;

export interface ShellShortcutActions {
  focusSearch: () => void;
  /** Zero-based index among the visible menu sections. */
  openSection: (index: number) => void;
  closeDrawer: () => void;
}

/** Handlers a screen registers while it is active. */
export interface ScreenShortcuts {
  create?: () => void;
  save?: () => void;
}

export class ShortcutMap {
  static readonly help: readonly { keys: string; action: string }[] = [
    { keys: 'Ctrl+K', action: 'Search' },
    { keys: 'Ctrl+N', action: 'New (on screens that support it)' },
    { keys: 'Ctrl+S', action: 'Save' },
    { keys: 'Esc', action: 'Close drawer' },
    { keys: 'Alt+1 to Alt+9', action: 'Open menu section' },
  ];

  private readonly screens: ScreenShortcuts[] = [];

  constructor(private readonly shell: ShellShortcutActions) {}

  /** The active screen's handlers; the returned function releases them. */
  register(screen: ScreenShortcuts): () => void {
    this.screens.push(screen);
    return () => {
      const index = this.screens.lastIndexOf(screen);
      if (index >= 0) this.screens.splice(index, 1);
    };
  }

  /** Returns true when the event was a shell shortcut. */
  handle(event: ShortcutEvent): boolean {
    if (event.isComposing) return false;
    // A key already handled (Ctrl+S by an open drawer, Escape by a field or popup such as a select
    // list or a calendar) does nothing more here.
    if (event.defaultPrevented) return false;
    const command = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    if (command) {
      const key = event.key.toLowerCase();
      const screen = this.screens.at(-1);
      const action =
        key === 'k'
          ? this.shell.focusSearch
          : key === 'n'
            ? (screen?.create ?? noop)
            : key === 's'
              ? (screen?.save ?? noop)
              : null;
      if (!action) return false;
      event.preventDefault();
      action();
      return true;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (!digit) return false;
      event.preventDefault();
      this.shell.openSection(Number(digit[1]) - 1);
      return true;
    }
    if (event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.shell.closeDrawer();
      return true;
    }
    return false;
  }
}

function noop(): void {
  // Ctrl+N / Ctrl+S on a screen without a handler: block the browser default only.
}
