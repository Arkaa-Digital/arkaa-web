import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { applyThemeMode, Avatar, Button, Icon, readThemeMode, type ThemeMode } from '@arkaa/ui';
import { Disclosure } from './disclosure';

const THEMES: readonly { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
  { mode: 'high-contrast', label: 'High contrast' },
];

/**
 * Avatar menu (DOC-007 01-app-shell): who is signed in, theme, keyboard shortcuts, language and
 * sign out. Nothing else of this lives in the top bar.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-account-menu',
  imports: [Avatar, Button, Icon],
  host: { '(document:click)': 'outside($event)', '(keydown.escape)': 'close(true)' },
  template: `
    <button
      #trigger
      arkaaButton
      variant="quiet"
      type="button"
      [iconOnly]="true"
      label="Account menu"
      class="bg-transparent!"
      aria-controls="arkaa-account-menu"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      <arkaa-avatar tone="brand" [name]="name()" />
    </button>
    @if (open()) {
      <section
        #panel
        id="arkaa-account-menu"
        aria-label="Account"
        class="fixed top-[52px] right-3 z-30 w-[280px] rounded-card border border-border bg-surface p-2 shadow-[0_12px_32px_rgb(42_35_32/0.16)]"
      >
        <header class="mb-1.5 border-b border-border px-2.5 pt-2 pb-3">
          <p class="m-0 font-semibold">{{ name() }}</p>
          @if (detail()) {
            <p class="m-0 text-caption text-text-muted">{{ detail() }}</p>
          }
        </header>
        <p id="arkaa-theme-label" class="m-0 flex items-center gap-2.5 px-2.5 py-2">
          <arkaa-icon name="sun" [size]="18" />Theme
        </p>
        <div
          role="group"
          aria-labelledby="arkaa-theme-label"
          class="flex flex-wrap gap-1 pr-2.5 pb-2 pl-[38px]"
        >
          @for (option of themes; track option.mode) {
            <button
              arkaaButton
              variant="secondary"
              size="compact"
              type="button"
              class="min-h-[26px]! px-2! text-caption!"
              [attr.aria-pressed]="mode() === option.mode"
              (click)="choose(option.mode)"
            >
              {{ option.label }}
            </button>
          }
        </div>
        <button
          arkaaButton
          variant="quiet"
          type="button"
          class="w-full justify-start! px-2.5! font-normal!"
          (click)="pick(preferences)"
        >
          <arkaa-icon name="sliders" [size]="18" />Preferences
          <span class="ml-auto text-dense text-text-muted">{{ densityLabel() }}</span>
        </button>
        <button
          arkaaButton
          variant="quiet"
          type="button"
          class="w-full justify-start! px-2.5! font-normal!"
          (click)="pick(shortcuts)"
        >
          <arkaa-icon name="keyboard" [size]="18" />Keyboard shortcuts
        </button>
        <p class="m-0 flex min-h-10 items-center gap-2.5 px-2.5">
          <arkaa-icon name="globe" [size]="18" />Language
          <span class="ml-auto text-dense text-text-muted">English</span>
        </p>
        <div aria-hidden="true" class="my-1.5 h-px bg-border"></div>
        <button
          arkaaButton
          variant="quiet"
          type="button"
          class="w-full justify-start! px-2.5! font-normal!"
          (click)="pick(signOut)"
        >
          <arkaa-icon name="sign-out" [size]="18" />Sign out
        </button>
      </section>
    }
  `,
})
export class AccountMenu extends Disclosure {
  readonly name = input.required<string>();
  /** Second header line, e.g. the user name and the hospital. */
  readonly detail = input('');
  /** The chosen density, shown beside Preferences (DOC-009). */
  readonly densityLabel = input('');
  readonly preferences = output();
  readonly shortcuts = output();
  readonly signOut = output();

  protected readonly themes = THEMES;
  protected readonly mode = signal<ThemeMode>(readThemeMode(document.documentElement));
  protected readonly trigger = viewChild.required('trigger', { read: ElementRef });
  protected readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected override opened() {
    this.panel()?.nativeElement.querySelector<HTMLButtonElement>('button')?.focus();
  }

  protected choose(mode: ThemeMode) {
    applyThemeMode(document.documentElement, mode);
    this.mode.set(mode);
  }

  protected pick(action: { emit(): void }) {
    this.close(false);
    action.emit();
  }
}
