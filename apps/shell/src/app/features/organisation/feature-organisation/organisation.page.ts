import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { type FormGroup, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  facilityToday,
  FACILITY_TYPES,
  type FacilityRecord,
  type FieldErrors,
  type NewFacility,
  OrganisationError,
  type ProfileInput,
  validateFacility,
  validateProfile,
} from '@arkaa/core';
import {
  Button,
  type Column,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  FieldInput,
  type HasUnsavedChanges,
  Icon,
  type MenuItem,
  PageHeader,
  SaveBar,
  type TableQuery,
  Toasts,
} from '@arkaa/ui';
import { FacilitiesStore } from '../data-access';
import {
  FACILITY_TYPE_LABELS,
  type FacilityRow,
  facilityRows,
  facilityTone,
  NABH_LABELS,
} from './organisation-view';

const errorText = (e: unknown, fallback: string) =>
  e instanceof OrganisationError && e.code === 'duplicate-code'
    ? 'This facility code is already used in the hospital'
    : e instanceof OrganisationError && e.code === 'invalid'
      ? 'Check the highlighted fields'
      : fallback;

/** Shows rule messages (from @arkaa/core validators or the server) under their fields. */
function showErrors(form: FormGroup, errors: FieldErrors) {
  for (const [key, message] of Object.entries(errors)) {
    const control = form.get(key);
    if (control && message) {
      control.setErrors({ rule: message });
      control.markAsTouched();
    }
  }
}

/** TEN-S01 hospital profile and TEN-S02 facilities, laid out per DOC-007 03 and 03b. */
@Component({
  selector: 'arkaa-organisation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Button,
    ConfirmDialog,
    DataTable,
    Drawer,
    Field,
    FieldInput,
    Icon,
    PageHeader,
    ReactiveFormsModule,
    SaveBar,
  ],
  template: `
    <arkaa-page-header
      title="Organisation"
      description="Your hospital group, its facilities and how it appears on bills and reports."
    >
      <button
        actions
        arkaaButton
        type="submit"
        form="hospital-profile"
        [disabled]="saving() || !dirty()"
      >
        Save
      </button>
    </arkaa-page-header>

    <form
      id="hospital-profile"
      aria-label="Hospital profile"
      class="mb-4 rounded-card border border-border bg-surface"
      [formGroup]="profile"
      (ngSubmit)="saveProfile()"
    >
      <section class="border-b border-border p-4">
        <h3 class="m-0 mb-3 text-[15px] font-semibold">Hospital profile</h3>
        <div class="grid grid-cols-2 gap-x-5 gap-y-3.5 max-[640px]:grid-cols-1">
          <arkaa-field label="Legal name" [required]="true">
            <input arkaaInput formControlName="legalName" autocomplete="organization" />
          </arkaa-field>
          <arkaa-field
            label="Display name"
            [required]="true"
            hint="Shown in the top bar and on printed documents"
          >
            <input arkaaInput formControlName="displayName" />
          </arkaa-field>
          <arkaa-field label="Time zone" [required]="true" hint="For example Asia/Kolkata">
            <input arkaaInput formControlName="defaultTimezone" />
          </arkaa-field>
        </div>
      </section>
      <section class="border-b border-border p-4">
        <h3 class="m-0 mb-3 text-[15px] font-semibold">Contact</h3>
        <div class="grid grid-cols-2 gap-x-5 gap-y-3.5 max-[640px]:grid-cols-1">
          <arkaa-field label="Contact name" [required]="true">
            <input arkaaInput formControlName="contactName" autocomplete="name" />
          </arkaa-field>
          <arkaa-field label="Email" [required]="true">
            <input arkaaInput type="email" formControlName="email" autocomplete="email" />
          </arkaa-field>
          <arkaa-field label="Mobile" [required]="true" hint="10 digits">
            <input arkaaInput inputmode="numeric" formControlName="mobile" autocomplete="tel" />
          </arkaa-field>
        </div>
      </section>
      <section class="p-4">
        <h3 class="m-0 mb-3 text-[15px] font-semibold">Tax and billing</h3>
        <div class="grid grid-cols-2 gap-x-5 gap-y-3.5 max-[640px]:grid-cols-1">
          <arkaa-field label="GSTIN" hint="15 characters, from your GST certificate">
            <input arkaaInput formControlName="billingGstin" />
          </arkaa-field>
        </div>
      </section>
    </form>

    <section
      class="rounded-card border border-border bg-surface"
      aria-labelledby="facilities-title"
    >
      <div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3.5">
        <h2 id="facilities-title" class="m-0 text-section font-semibold">Facilities</h2>
        <button arkaaButton variant="secondary" type="button" class="ml-auto" (click)="edit(null)">
          <arkaa-icon name="add" [size]="18" />Add facility
        </button>
      </div>
      <arkaa-data-table
        label="Facilities"
        [columns]="columns"
        [source]="source"
        [rowKey]="rowKey"
        [rowLabel]="rowName"
        [searchTypes]="searchTypes"
        [rowActions]="rowActions"
        maxHeight="none"
        (open)="edit($event.record)"
        (rowAction)="act($event.action, $event.row.record)"
      />
    </section>

    <arkaa-save-bar
      class="fixed! right-0 bottom-0 left-(--arkaa-nav-width) z-20 px-6! shadow-[0_-4px_12px_rgb(42_35_32/0.06)]"
      form="hospital-profile"
      [dirty]="dirty()"
      [saving]="saving()"
      (cancelled)="resetProfile()"
    />

    <arkaa-drawer [title]="editingId() ? 'Edit facility' : 'Add facility'" [(open)]="drawerOpen">
      <form id="facility" class="grid gap-3.5" [formGroup]="facility" (ngSubmit)="saveFacility()">
        <arkaa-field label="Facility name" [required]="true">
          <input arkaaInput formControlName="name" />
        </arkaa-field>
        <arkaa-field
          label="Facility code"
          [required]="true"
          [hint]="
            editingId()
              ? 'The code cannot change'
              : 'Letters, digits and hyphens; it cannot change later'
          "
        >
          <input arkaaInput formControlName="code" [readOnly]="!!editingId()" />
        </arkaa-field>
        <arkaa-field label="Facility type">
          <select arkaaInput formControlName="type">
            @for (t of types; track t.value) {
              <option [value]="t.value">{{ t.label }}</option>
            }
          </select>
        </arkaa-field>
        <arkaa-field label="State code" [required]="true" hint="GST state code, for example 27">
          <input arkaaInput inputmode="numeric" formControlName="stateCode" />
        </arkaa-field>
        <arkaa-field label="Time zone" hint="Leave empty to use the hospital's time zone">
          <input arkaaInput formControlName="timezone" />
        </arkaa-field>
        <arkaa-field label="HFR ID" hint="Health Facility Registry ID, if registered">
          <input arkaaInput formControlName="hfrId" />
        </arkaa-field>
        <arkaa-field label="NABH status">
          <select arkaaInput formControlName="nabhStatus">
            @for (n of nabh; track n.value) {
              <option [value]="n.value">{{ n.label }}</option>
            }
          </select>
        </arkaa-field>
        <arkaa-field
          label="Facility GSTIN"
          hint="Only if the facility has its own GST registration"
        >
          <input arkaaInput formControlName="gstin" />
        </arkaa-field>
        @if (drawerError()) {
          <p role="alert" class="m-0 text-caption text-error">{{ drawerError() }}</p>
        }
      </form>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="drawerOpen.set(false)"
      >
        Cancel
      </button>
      <button drawer-actions arkaaButton type="submit" form="facility">
        {{ editingId() ? 'Save facility' : 'Add facility' }}
      </button>
    </arkaa-drawer>

    <arkaa-confirm-dialog
      [title]="'Deactivate ' + (deactivating()?.name ?? '') + '?'"
      message="The facility stays active until the end of today in its time zone. Records are kept; nothing is deleted."
      confirmLabel="Deactivate"
      [destructive]="true"
      [(open)]="confirming"
      (confirmed)="deactivate()"
    />
  `,
})
export class Organisation implements HasUnsavedChanges {
  private readonly store = inject(FacilitiesStore);
  private readonly toasts = inject(Toasts);
  private readonly fb = new FormBuilder().nonNullable;
  private readonly table = viewChild(DataTable);

  protected readonly types = FACILITY_TYPES.map((value) => ({
    value,
    label: FACILITY_TYPE_LABELS[value],
  }));
  protected readonly nabh = (Object.keys(NABH_LABELS) as (keyof typeof NABH_LABELS)[]).map(
    (value) => ({ value, label: NABH_LABELS[value] }),
  );
  protected readonly profile = this.fb.group({
    legalName: ['', Validators.required],
    displayName: ['', Validators.required],
    defaultTimezone: ['', Validators.required],
    contactName: ['', Validators.required],
    email: ['', Validators.required],
    mobile: ['', Validators.required],
    billingGstin: [''],
  });
  protected readonly facility = this.fb.group({
    code: ['', Validators.required],
    name: ['', Validators.required],
    type: this.fb.control<NewFacility['type']>('HOSPITAL'),
    stateCode: ['', Validators.required],
    timezone: [''],
    hfrId: [''],
    nabhStatus: this.fb.control<NewFacility['nabhStatus']>('NONE'),
    gstin: [''],
  });

  /** Clock for the deactivation date; tests set a fixed time. */
  now: () => Date = () => new Date();
  protected readonly facilities = this.store.entities;
  protected readonly dirty = signal(false);
  protected readonly saving = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly deactivating = signal<FacilityRecord | null>(null);
  protected readonly confirming = signal(false);

  protected readonly columns: Column<FacilityRow>[] = [
    { key: 'name', header: 'Name' },
    { key: 'code', header: 'Code' },
    { key: 'type', header: 'Type' },
    { key: 'status', header: 'Status', tone: (value) => facilityTone(String(value)) },
  ];
  protected readonly searchTypes = [{ code: 'name', label: 'Name or code' }];
  protected readonly rowActions: MenuItem[] = [
    { id: 'edit', label: 'Edit' },
    { id: 'deactivate', label: 'Deactivate', danger: true },
  ];
  protected readonly rowKey = (row: FacilityRow) => row.id;
  protected readonly rowName = (row: FacilityRow) => row.name;
  protected readonly source = async ({ text }: TableQuery) => ({
    rows: facilityRows(this.facilities(), text),
    nextCursor: null,
  });

  constructor() {
    this.profile.valueChanges.subscribe(() => this.dirty.set(this.profile.dirty));
    void this.store.load().then(() => {
      this.fillProfile();
      this.table()?.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.profile.dirty;
  }

  protected resetProfile() {
    this.fillProfile();
  }

  protected async saveProfile() {
    const input = this.profileInput();
    const errors = validateProfile(input);
    if (Object.keys(errors).length) {
      showErrors(this.profile, errors);
      return;
    }
    this.saving.set(true);
    try {
      await this.store.saveProfile(input);
      this.fillProfile();
      this.toasts.show('success', 'Hospital profile saved');
    } catch (e) {
      if (e instanceof OrganisationError) showErrors(this.profile, e.fields);
      this.toasts.show('error', errorText(e, 'Could not save the hospital profile; try again'));
    } finally {
      this.saving.set(false);
    }
  }

  protected edit(f: FacilityRecord | null) {
    this.facility.reset({
      code: f?.code ?? '',
      name: f?.name ?? '',
      type: f?.type ?? 'HOSPITAL',
      stateCode: f?.stateCode ?? '',
      timezone: f?.timezone ?? '',
      hfrId: f?.hfrId ?? '',
      nabhStatus: f?.nabhStatus ?? 'NONE',
      gstin: f?.gstin ?? '',
    });
    this.editingId.set(f?.id ?? null);
    this.drawerError.set('');
    this.drawerOpen.set(true);
  }

  protected act(action: string, f: FacilityRecord) {
    if (action === 'edit') {
      this.edit(f);
      return;
    }
    if (!f.active || f.inactiveFrom) {
      this.toasts.show('info', `${f.name} is already deactivated`);
      return;
    }
    this.deactivating.set(f);
    this.confirming.set(true);
  }

  protected async saveFacility() {
    const value = this.facility.getRawValue();
    const input: NewFacility = {
      ...value,
      hfrId: value.hfrId.trim() || null,
      gstin: value.gstin.trim() || null,
    };
    const errors = validateFacility(input);
    if (Object.keys(errors).length) {
      showErrors(this.facility, errors);
      this.drawerError.set('Check the highlighted fields');
      return;
    }
    const id = this.editingId();
    try {
      if (id) await this.store.updateFacility(id, input);
      else await this.store.addFacility(input);
      this.drawerOpen.set(false);
      this.toasts.show('success', `${input.name} saved`);
      this.table()?.reload();
    } catch (e) {
      if (e instanceof OrganisationError) showErrors(this.facility, e.fields);
      this.drawerError.set(errorText(e, 'Could not save the facility; try again'));
    }
  }

  protected async deactivate() {
    const f = this.deactivating();
    if (!f) return;
    this.confirming.set(false);
    this.deactivating.set(null);
    const from = facilityToday(f.timezone, this.store.profile()?.defaultTimezone, this.now());
    await this.store.deactivate(f.id, from);
    this.toasts.show('success', `${f.name} deactivated from ${from}`);
    this.table()?.reload();
  }

  private fillProfile() {
    const p = this.store.profile();
    if (!p) return;
    this.profile.reset({
      legalName: p.legalName,
      displayName: p.displayName,
      defaultTimezone: p.defaultTimezone,
      contactName: p.contact.name,
      email: p.contact.email,
      mobile: p.contact.mobile,
      billingGstin: p.billingGstin ?? '',
    });
    this.dirty.set(false);
  }

  private profileInput(): ProfileInput {
    const v = this.profile.getRawValue();
    const stored = this.store.profile();
    return {
      legalName: v.legalName,
      displayName: v.displayName,
      defaultTimezone: v.defaultTimezone,
      contact: {
        name: v.contactName,
        designation: stored?.contact.designation ?? '',
        mobile: v.mobile,
        email: v.email,
      },
      billingGstin: v.billingGstin.trim() || null,
    };
  }
}
