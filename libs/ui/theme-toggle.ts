import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { applyThemeMode, readThemeMode, type ThemeMode } from './theme-mode';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-theme-toggle',
  template: `
    <button
      type="button"
      class="min-h-10 px-3"
      [attr.aria-pressed]="mode() === 'dark'"
      (click)="choose('dark')"
    >
      Dark mode
    </button>
    <button
      type="button"
      class="min-h-10 px-3"
      [attr.aria-pressed]="mode() === 'high-contrast'"
      (click)="choose('high-contrast')"
    >
      High contrast
    </button>
  `,
})
export class ThemeToggle {
  protected readonly mode = signal<ThemeMode>(readThemeMode(document.documentElement));

  protected choose(mode: ThemeMode) {
    const next = this.mode() === mode ? 'light' : mode;
    applyThemeMode(document.documentElement, next);
    this.mode.set(next);
  }
}
