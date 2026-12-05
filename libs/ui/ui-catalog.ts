import { Component } from '@angular/core';
import { ButtonModule } from 'primeng/button';

@Component({
  selector: 'arkaa-ui-catalog',
  imports: [ButtonModule],
  template: `
    <section class="grid gap-4 rounded-lg border border-border bg-surface p-6">
      <h2 class="text-page font-semibold">Arkaa UI catalog</h2>
      <h3 class="text-section font-semibold">Typography</h3>
      <p class="text-body">Body text · 14/20</p>
      <p class="text-dense tabular-nums">Dense text · 13/18 · ₹1,23,456.00</p>
      <p class="text-caption font-medium text-text-muted">Caption · 12/16</p>
      <h3 class="text-section font-semibold">Colors</h3>
      <ul class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        @for (color of colors; track color) {
          <li class="flex items-center gap-2 text-caption">
            <span
              class="size-4 shrink-0 rounded border border-border"
              [style.background-color]="'var(--color-' + color + ')'"
              aria-hidden="true"
            ></span>
            {{ color }}
          </li>
        }
      </ul>
      <h3 class="text-section font-semibold">PrimeNG</h3>
      <p-button label="Primary button" />
    </section>
  `,
})
export class UiCatalog {
  protected readonly colors =
    'primary primary-dark secondary background surface border text text-muted success warning error info flag-allergy flag-vip flag-mlc flag-mlc-bg flag-emergency flag-insurance'.split(
      ' ',
    );
}
