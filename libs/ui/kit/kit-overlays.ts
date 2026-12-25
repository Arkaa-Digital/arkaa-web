import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Drawer } from '../form/drawer';
import { Select } from '../fields/select';
import { Field, FieldInput } from '../form/field';
import { Button } from '../primitives/button';
import { ConfirmDialog } from '../primitives/confirm-dialog';
import { DateInput } from '../fields/date-input';
import { Dialog } from '../primitives/dialog';
import { Menu, type MenuItem } from '../primitives/menu';
import { Tooltip } from '../primitives/tooltip';
import { Icon } from '../primitives/icon';
import { PageHeader } from '../primitives/page-header';
import { Toaster, Toasts } from '../primitives/toaster';

/**
 * WEB-034 `/kit/overlays`: the drawer with its unsaved-changes question, the dialog, a
 * confirmation that names the record, and toasts with Undo (standard 04 §6, §9), and
 * the menu, popover and tooltip entrance.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-kit-overlays',
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Drawer,
    Dialog,
    ConfirmDialog,
    Field,
    FieldInput,
    Select,
    Button,
    Icon,
    Menu,
    Tooltip,
    DateInput,
    Toaster,
  ],
  template: `
    <arkaa-page-header title="Overlays and feedback" />
    <div class="grid max-w-[1080px] gap-8">
      <section aria-labelledby="kit-panels">
        <h2 id="kit-panels" class="mb-3 text-section font-semibold">Drawer and dialogs</h2>
        <div class="flex flex-wrap items-center gap-2">
          <button arkaaButton type="button" (click)="edit()">
            <arkaa-icon name="edit" [size]="16" /> Edit Ward 3B
          </button>
          <button arkaaButton type="button" variant="secondary" (click)="dialogOpen.set(true)">
            Open dialog
          </button>
          <button
            arkaaButton
            type="button"
            variant="danger-outline"
            (click)="confirmOpen.set(true)"
          >
            Deactivate Ward 3B
          </button>
        </div>
      </section>
      <section aria-labelledby="kit-toasts">
        <h2 id="kit-toasts" class="mb-3 text-section font-semibold">Toasts</h2>
        <div class="flex flex-wrap items-center gap-2">
          <button arkaaButton type="button" variant="secondary" (click)="toast('success')">
            Success
          </button>
          <button arkaaButton type="button" variant="secondary" (click)="toast('warning')">
            Warning
          </button>
          <button arkaaButton type="button" variant="secondary" (click)="toast('error')">
            Error
          </button>
          <span class="text-caption text-text-muted" aria-live="polite"
            >Ward 3B is {{ active() ? 'active' : 'inactive' }}; undone {{ undos() }} times</span
          >
        </div>
      </section>
      <section aria-labelledby="kit-popovers">
        <h2 id="kit-popovers" class="mb-3 text-section font-semibold">
          Menus, popovers and tooltips
        </h2>
        <div class="flex flex-wrap items-end gap-4">
          <arkaa-menu label="Ward actions" [items]="wardActions" />
          <button arkaaButton type="button" variant="secondary" [iconOnly]="true" label="Print">
            <arkaa-icon name="printer" [size]="16" />
          </button>
          <arkaa-field label="Admission date" class="w-48">
            <arkaa-date-input [formControl]="admitted" />
          </arkaa-field>
          <arkaa-field label="Ward type" class="w-48">
            <arkaa-select [formControl]="kind" [options]="wardTypes" />
          </arkaa-field>
        </div>
        <p class="mt-4 mb-1 text-caption text-text-muted">Cut-off text shows the rest on hover</p>
        <div class="grid w-48 gap-1 text-body">
          <span arkaaTooltip [arkaaTooltipOverflow]="true" class="truncate" data-testid="cut-off"
            >Paediatric intensive care, second floor east wing</span
          >
          <span arkaaTooltip [arkaaTooltipOverflow]="true" class="truncate" data-testid="fits"
            >Ward 3B</span
          >
        </div>
      </section>
    </div>

    <arkaa-drawer
      title="Edit ward"
      width="standard"
      [dirty]="form.dirty"
      [(open)]="drawerOpen"
      (closed)="form.reset(initial)"
    >
      <form [formGroup]="form" class="grid gap-(--space-field-y)">
        <arkaa-field label="Ward name" [required]="true">
          <input arkaaInput formControlName="name" />
        </arkaa-field>
        <arkaa-field label="Ward type">
          <arkaa-select formControlName="type" [options]="wardTypes" />
        </arkaa-field>
        <arkaa-field label="Beds">
          <input arkaaInput type="number" formControlName="beds" class="tabular-nums" />
        </arkaa-field>
      </form>
      <div drawer-actions class="flex gap-2">
        <button arkaaButton variant="secondary" type="button" (click)="drawerOpen.set(false)">
          Cancel
        </button>
        <button arkaaButton type="button" (click)="save()">Save</button>
      </div>
    </arkaa-drawer>

    <arkaa-dialog title="Choose a ward" size="narrow" [(open)]="dialogOpen">
      <p class="m-0 p-4 text-body">Dialogs fade in and scale from 98 % over 200 ms.</p>
      <div dialog-actions class="flex gap-2">
        <button arkaaButton variant="secondary" type="button" (click)="dialogOpen.set(false)">
          Close
        </button>
      </div>
    </arkaa-dialog>

    <arkaa-confirm-dialog
      title="Deactivate Ward 3B?"
      message="Ward 3B stops taking admissions. Its beds and history are kept, and you can reactivate it."
      confirmLabel="Deactivate"
      [destructive]="true"
      [(open)]="confirmOpen"
      (confirmed)="deactivate()"
    />
    <arkaa-toaster />
  `,
})
export class KitOverlays {
  private readonly toasts = inject(Toasts);
  protected readonly initial = { name: 'Ward 3B', type: 'general', beds: 24 };
  protected readonly wardTypes = [
    { value: 'general', label: 'General' },
    { value: 'icu', label: 'Intensive care' },
    { value: 'paediatric', label: 'Paediatric' },
  ];
  protected readonly form = new FormGroup({
    name: new FormControl(this.initial.name, Validators.required),
    type: new FormControl<string | null>(this.initial.type),
    beds: new FormControl<number | null>(this.initial.beds),
  });
  protected readonly wardActions: MenuItem[] = [
    { id: 'edit', label: 'Edit', icon: 'edit' },
    { id: 'deactivate', label: 'Deactivate', danger: true },
  ];
  protected readonly admitted = new FormControl<string | null>(null);
  protected readonly kind = new FormControl<string | null>('general');
  protected readonly drawerOpen = signal(false);
  protected readonly dialogOpen = signal(false);
  protected readonly confirmOpen = signal(false);
  protected readonly active = signal(true);
  protected readonly undos = signal(0);

  protected edit() {
    this.form.reset(this.initial);
    this.drawerOpen.set(true);
  }

  protected save() {
    this.form.markAsPristine();
    this.drawerOpen.set(false);
    this.toasts.show('success', 'Ward 3B saved');
  }

  protected deactivate() {
    this.active.set(false);
    this.toasts.show('success', 'Ward 3B deactivated', {
      undo: () => {
        this.active.set(true);
        this.undos.update((n) => n + 1);
      },
    });
  }

  protected toast(tone: 'success' | 'warning' | 'error') {
    const text = {
      success: 'Department Cardiology added',
      warning: 'Tax rate not yet confirmed',
      error: 'Could not save. Try again.',
    }[tone];
    this.toasts.show(tone, text);
  }
}
