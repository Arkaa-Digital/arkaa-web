import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Avatar } from './primitives/avatar';
import { Badge } from './primitives/badge';
import { Button } from './primitives/button';
import { ConfirmDialog } from './primitives/confirm-dialog';
import { Icon } from './primitives/icon';
import { ICON_NAMES } from './primitives/icons';
import { KpiCard } from './primitives/kpi-card';
import { Menu } from './primitives/menu';
import { Notice } from './primitives/notice';
import { Stepper } from './primitives/stepper';
import { PageHeader } from './primitives/page-header';
import { StatusChip } from './primitives/status-chip';
import { FieldsDemo } from './fields/fields-demo';
import { DrawerFormDemo } from './form/drawer-form-demo';
import { FormLayoutDemo } from './form/form-layout-demo';
import { FilterChips } from './primitives/filter-chips';
import { Tabs } from './primitives/tabs';
import { Toaster, Toasts } from './primitives/toaster';
import { GridDemo, TableDemo, VirtualTableDemo } from './table/table-demo';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-ui-catalog',
  imports: [
    Avatar,
    Badge,
    Button,
    ConfirmDialog,
    DrawerFormDemo,
    FieldsDemo,
    FilterChips,
    FormLayoutDemo,
    Icon,
    KpiCard,
    Menu,
    PageHeader,
    StatusChip,
    Tabs,
    Toaster,
    TableDemo,
    VirtualTableDemo,
    GridDemo,
    Notice,
    Stepper,
  ],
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
      <h3 class="text-section font-semibold">Page header</h3>
      <arkaa-page-header
        title="Users"
        description="People who can sign in to this facility."
        [crumbs]="[{ label: 'Administration', link: '/' }, { label: 'Users' }]"
      >
        <ng-container actions>
          <button arkaaButton variant="secondary" type="button">Export</button>
          <button arkaaButton type="button">Add user</button>
        </ng-container>
      </arkaa-page-header>
      <h3 class="text-section font-semibold">Buttons</h3>
      <div class="flex flex-wrap items-center gap-2">
        <button arkaaButton type="button">Primary button</button>
        <button arkaaButton variant="secondary" type="button">Secondary</button>
        <button arkaaButton variant="ghost" type="button">Ghost</button>
        <button arkaaButton variant="danger" type="button">Delete</button>
        <button arkaaButton type="button" disabled>Disabled</button>
        <button arkaaButton size="compact" variant="secondary" type="button">Compact</button>
        <button arkaaButton variant="ghost" type="button" [iconOnly]="true" label="Edit user">
          <span aria-hidden="true">✎</span>
        </button>
      </div>
      <h3 class="text-section font-semibold">Status chips and badges</h3>
      <div class="flex flex-wrap items-center gap-2">
        <arkaa-status-chip tone="done">Active</arkaa-status-chip>
        <arkaa-status-chip tone="waiting">Pending</arkaa-status-chip>
        <arkaa-status-chip tone="doctor">With doctor</arkaa-status-chip>
        <arkaa-status-chip tone="billing">Billing</arkaa-status-chip>
        <arkaa-status-chip tone="danger">Locked</arkaa-status-chip>
        <arkaa-status-chip>Inactive</arkaa-status-chip>
        <span class="text-body">Pending <arkaa-badge [count]="3" label="pending" /></span>
        <span class="text-body">All <arkaa-badge [count]="240" label="users" /></span>
      </div>
      <h3 class="text-section font-semibold">Tabs and filter chips</h3>
      <arkaa-tabs label="User views" [tabs]="tabs" [(selected)]="tab" />
      <arkaa-filter-chips label="Status" [chips]="chips" [(selected)]="chip" />
      <h3 class="text-section font-semibold">Avatar and toasts</h3>
      <div class="flex flex-wrap items-center gap-3">
        <span class="inline-flex items-center gap-2 text-body"
          ><arkaa-avatar name="Asha Rao" /> Asha Rao</span
        >
        <span class="inline-flex items-center gap-2 text-dense"
          ><arkaa-avatar name="Meera Nair" size="compact" /> Meera Nair</span
        >
        <button
          arkaaButton
          variant="secondary"
          type="button"
          (click)="toasts.show('success', 'User saved')"
        >
          Show success toast
        </button>
        <button
          arkaaButton
          variant="secondary"
          type="button"
          (click)="toasts.show('error', 'Could not save. Try again.')"
        >
          Show error toast
        </button>
      </div>
      <arkaa-toaster />
      <h3 class="text-section font-semibold">Confirm dialog</h3>
      <div>
        <button arkaaButton variant="danger" type="button" (click)="confirming.set(true)">
          Deactivate user
        </button>
      </div>
      <arkaa-confirm-dialog
        title="Deactivate Asha Rao?"
        message="She will be signed out and cannot sign in until reactivated."
        confirmLabel="Deactivate"
        [destructive]="true"
        [(open)]="confirming"
        (confirmed)="toasts.show('success', 'User deactivated')"
      />
      <h3 class="text-section font-semibold">Icons</h3>
      <ul class="m-0 grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-6 lg:grid-cols-10">
        @for (name of icons; track name) {
          <li class="grid justify-items-center gap-1 text-caption text-text-muted">
            <arkaa-icon [name]="name" class="text-text" />
            {{ name }}
          </li>
        }
      </ul>
      <div class="flex gap-2">
        <button arkaaButton type="button"><arkaa-icon name="add" />Add user</button>
        <button arkaaButton variant="ghost" [iconOnly]="true" label="Settings" type="button">
          <arkaa-icon name="settings" />
        </button>
      </div>
      <h3 class="text-section font-semibold">Menu</h3>
      <div class="flex flex-wrap items-center gap-3">
        <arkaa-menu
          label="Actions"
          [items]="menuItems"
          (selected)="toasts.show('info', 'Chosen: ' + menuLabel($event))"
        />
        <arkaa-menu
          label="More actions for Asha Rao"
          [iconOnly]="true"
          variant="ghost"
          align="end"
          [items]="menuItems"
          (selected)="toasts.show('info', 'Chosen: ' + menuLabel($event))"
        >
          <arkaa-icon arkaaMenuTrigger name="more" />
        </arkaa-menu>
      </div>
      <h3 class="text-section font-semibold">KPI cards</h3>
      <div class="grid gap-3 sm:grid-cols-3">
        <arkaa-kpi-card label="Active users" value="42" [current]="42" [previous]="35" />
        <arkaa-kpi-card label="Locked accounts" value="3" [current]="3" [previous]="4" />
        <arkaa-kpi-card label="Facilities" value="5" />
      </div>
      <h3 class="text-section font-semibold">Steps and notice</h3>
      <arkaa-stepper label="Import steps" [steps]="steps" [current]="2" />
      <arkaa-notice title="Only the 1,180 ready rows are imported">
        Rows with errors and possible duplicates are left out.
      </arkaa-notice>
      <h3 class="text-section font-semibold">Fields</h3>
      <p class="text-caption text-text-muted">
        Import from <code>@arkaa/ui</code>: <code>arkaa-digits-field</code> (kind mobile, pincode or
        aadhaar) and <code>arkaa-date-age-field</code>. Both work with reactive forms and add their
        own validators.
      </p>
      <arkaa-fields-demo />
      <h3 class="text-section font-semibold">Form layout</h3>
      <p class="text-caption text-text-muted">
        <code>arkaa-field</code> with an <code>arkaaInput</code> control (label, hint, one error
        line once touched), a two-column grid that becomes one column on phones, and
        <code>arkaa-save-bar</code> (sticky; Save is off until something changes). Routes add
        <code>canDeactivate: [unsavedChangesGuard]</code> to ask before discarding changes.
      </p>
      <arkaa-form-layout-demo />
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
      <p class="text-caption text-text-muted">
        Long lists set <code>virtual</code>: only the visible rows are rendered, the header stays in
        place while scrolling, and the density toggle switches between comfortable and compact rows.
      </p>
      <arkaa-virtual-table-demo />
      <p class="text-caption text-text-muted">
        With a <code>gridId</code> the grid keeps text size (<kbd>A-</kbd> / <kbd>A+</kbd>), hidden
        columns and widths per user on this device, shows the bulk bar while rows are selected and a
        footer with the loaded range of all matching rows.
      </p>
      <arkaa-grid-demo />
    </section>
  `,
})
export class UiCatalog {
  protected readonly toasts = inject(Toasts);
  protected readonly confirming = signal(false);
  protected readonly icons = ICON_NAMES;
  protected readonly steps = ['Template', 'Upload', 'Review', 'Import'];
  protected readonly menuItems = [
    { id: 'edit', label: 'Edit details' },
    { id: 'reset', label: 'Reset password' },
    { id: 'unlock', label: 'Unlock account', disabled: true },
    { id: 'deactivate', label: 'Deactivate', danger: true },
  ];
  protected menuLabel(id: string): string {
    return this.menuItems.find((item) => item.id === id)?.label ?? '';
  }
  protected readonly tabs = [
    { id: 'users', label: 'Users', count: 240 },
    { id: 'invites', label: 'Invitations', count: 4 },
    { id: 'audit', label: 'Sign-in history' },
  ];
  protected readonly tab = signal('users');
  protected readonly chips = [
    { id: 'all', label: 'All', count: 240 },
    { id: 'active', label: 'Active', count: 228 },
    { id: 'locked', label: 'Locked', count: 3 },
  ];
  protected readonly chip = signal('all');
  protected readonly colors =
    'primary primary-dark secondary background surface border text text-muted success warning error info flag-allergy flag-vip flag-mlc flag-mlc-bg flag-emergency flag-insurance'.split(
      ' ',
    );
}
