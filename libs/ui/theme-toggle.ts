import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-theme-toggle',
  template: `
    <button type="button" class="min-h-10 px-3" [attr.aria-pressed]="dark()" (click)="toggle()">
      Dark mode
    </button>
  `,
})
export class ThemeToggle {
  protected readonly dark = signal(document.documentElement.classList.contains('arkaa-dark'));

  protected toggle() {
    this.dark.update((dark) => !dark);
    document.documentElement.classList.toggle('arkaa-dark', this.dark());
  }
}
