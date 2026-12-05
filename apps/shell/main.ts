import { Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterLink, RouterOutlet } from '@angular/router';
import { provideArkaaHttp } from '@arkaa/core';
import { provideArkaaUi } from '@arkaa/ui';

@Component({
  selector: 'arkaa-shell',
  imports: [RouterLink, RouterOutlet],
  template: `
    <div class="mx-auto max-w-5xl p-6">
      <header class="mb-6 flex flex-wrap items-center gap-4 border-b border-border pb-4">
        <h1 class="text-page font-semibold">Arkaa</h1>
        <nav class="flex gap-4" aria-label="Main">
          <a class="text-primary underline" routerLink="/">Home</a>
          <a class="text-primary underline" routerLink="/ui">UI catalog</a>
        </nav>
        <button
          type="button"
          class="ml-auto min-h-10 px-3"
          [attr.aria-pressed]="dark()"
          (click)="toggleTheme()"
        >
          Dark mode
        </button>
      </header>
      <main><router-outlet /></main>
    </div>
  `,
})
class Shell {
  protected readonly dark = signal(false);

  protected toggleTheme() {
    this.dark.update((dark) => !dark);
    document.documentElement.classList.toggle('arkaa-dark', this.dark());
  }
}

bootstrapApplication(Shell, {
  providers: [
    provideArkaaHttp(),
    provideArkaaUi(),
    provideRouter([
      {
        path: 'ui',
        loadComponent: () => import('../../libs/ui/ui-catalog').then((ui) => ui.UiCatalog),
      },
    ]),
  ],
}).catch((error: unknown) => console.error(error));
