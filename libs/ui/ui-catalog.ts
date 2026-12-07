import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { FieldsDemo } from './fields/fields-demo';
import { DrawerFormDemo } from './form/drawer-form-demo';
import { TableDemo } from './table/table-demo';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-ui-catalog',
  imports: [ButtonModule, DrawerFormDemo, FieldsDemo, TableDemo],
  template: `
    <section class="grid gap-4 rounded-card border border-border bg-surface p-6">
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
      <h3 class="text-section font-semibold">Fields</h3>
      <p class="text-caption text-text-muted">
        Import from <code>@arkaa/ui</code>: <code>arkaa-digits-field</code> (kind mobile, pincode or
        aadhaar) and <code>arkaa-date-age-field</code>. Both work with reactive forms and add their
        own validators.
      </p>
      <arkaa-fields-demo />
      <h3 class="text-section font-semibold">Drawer form</h3>
      <p class="text-caption text-text-muted">
        <code>arkaa-drawer</code> (native modal dialog: Esc closes, focus stays inside) and
        <code>arkaa-form-section</code> (collapsible; the header counts invalid touched fields and
        opens on save when it has errors).
      </p>
      <arkaa-drawer-form-demo />
      <h3 class="text-section font-semibold">Data table</h3>
      <p class="text-caption text-text-muted">
        <code>arkaa-data-table</code>: search type and debounced search, filters, multi-select,
        cursor "Load more", CSV/XLSX export of the selected (or all loaded) rows when
        <code>canExport</code> is set from the user's export permission. Keys: <kbd>/</kbd> search,
        arrows move between rows, <kbd>Space</kbd> selects, <kbd>Enter</kbd> opens.
      </p>
      <arkaa-table-demo />
    </section>
  `,
})
export class UiCatalog {
  protected readonly colors =
    'primary primary-dark secondary background surface border text text-muted success warning error info flag-allergy flag-vip flag-mlc flag-mlc-bg flag-emergency flag-insurance'.split(
      ' ',
    );
}
