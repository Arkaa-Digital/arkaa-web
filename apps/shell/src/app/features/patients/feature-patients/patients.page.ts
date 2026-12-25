import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PatientDirectoryError, type PatientSummary, ShellSession } from '@arkaa/core';
import {
  Button,
  type Column,
  DataTable,
  type DocumentRow,
  Drawer,
  FileRepeater,
  Field,
  FieldInput,
  FilterChips,
  Icon,
  type MenuItem,
  PageHeader,
  PhotoCapture,
  type TableQuery,
  Toasts,
} from '@arkaa/ui';
import { PatientDirectoryStore } from '../data-access';
import { ImportPatientsDrawer } from './import-patients.drawer';
import {
  listablePatients,
  patientSearch,
  patientChips,
  type PatientRow,
  patientRow,
  patientTone,
  flagTone,
} from './patients-view';
import {
  BLOOD_GROUP_OPTIONS,
  CLINICAL_FLAGS,
  MEDICO_LEGAL_DOCUMENT_TYPES,
  medicoLegalEvidence,
  MARITAL_STATUS_OPTIONS,
  RELATION_OPTIONS,
  STATE_OPTIONS,
  TITLE_OPTIONS,
  duplicateKey,
  duplicateNotice,
  GENDER_OPTIONS,
  registrationFeeLines,
  registrationMessage,
  toRegistration,
} from './register-patient';

/**
 * PAT-S01 Patients per DOC-007 12: find patients by name, UHID or mobile; mobile numbers masked;
 * restricted records are never listed.
 */
@Component({
  selector: 'arkaa-patients',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Button,
    DataTable,
    Drawer,
    Field,
    FieldInput,
    FileRepeater,
    FilterChips,
    Icon,
    ImportPatientsDrawer,
    PageHeader,
    PhotoCapture,
    ReactiveFormsModule,
  ],
  template: `
    <arkaa-page-header
      title="Patients"
      description="Find, register and update patients of this facility."
      [crumbs]="crumbs"
    >
      @if (canImport()) {
        <button actions arkaaButton variant="secondary" type="button" (click)="importing.set(true)">
          Import
        </button>
      }
      @if (canRegister()) {
        <button actions arkaaButton type="button" (click)="startRegister()">
          <arkaa-icon name="add" [size]="18" />Register patient
        </button>
      }
    </arkaa-page-header>
    <section class="rounded-card border border-border bg-surface">
      <arkaa-data-table
        class="block px-4 pt-3"
        label="Patients"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="name"
        [selectable]="false"
        [inlineSearch]="true"
        searchPlaceholder="Search by name, UHID or mobile"
        [searchTypes]="searchTypes"
        [rowActions]="rowActions"
        maxHeight="none"
        (open)="open($event.id)"
        (rowAction)="open($event.row.id)"
      >
        <arkaa-filter-chips
          table-toolbar
          label="Patients"
          [chips]="chips()"
          [selected]="chip()"
          (selectedChange)="filter($event)"
        />
      </arkaa-data-table>
      <p class="m-0 border-t border-border px-4 py-3 text-caption text-text-muted">
        Mobile numbers are shown masked. Patients marked restricted are not listed; they are found
        by UHID by staff with the restricted-records permission.
      </p>
    </section>

    @if (canImport()) {
      <arkaa-import-patients
        [(open)]="importing"
        [facility]="facilityName()"
        (imported)="table()?.reload()"
      />
    }

    <arkaa-drawer title="Register patient" [(open)]="registering">
      <form id="register-patient" class="grid gap-6" [formGroup]="form" (ngSubmit)="register()">
        @if (duplicate()) {
          <div
            role="alert"
            class="rounded-card border-l-4 border-warning bg-surface-muted px-4 py-3 text-body"
          >
            <p class="m-0 font-semibold">Possible existing patient</p>
            <p class="m-0 text-caption">
              {{ duplicateText() }} Check the record, or select Register patient again to register a
              new patient.
            </p>
          </div>
        }
        <fieldset class="m-0 grid gap-4 border-0 p-0 sm:grid-cols-2">
          <legend class="mb-3 text-section font-semibold">Basic identity</legend>
          <arkaa-field label="Title">
            <select arkaaInput formControlName="title">
              @for (t of titles; track t.value) {
                <option [value]="t.value">{{ t.label }}</option>
              }
            </select>
          </arkaa-field>
          <arkaa-field label="First name" [required]="true">
            <input arkaaInput formControlName="firstName" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Middle name">
            <input arkaaInput formControlName="middleName" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Last name">
            <input arkaaInput formControlName="lastName" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Date of birth" hint="Fills the age automatically">
            <input arkaaInput type="date" formControlName="dateOfBirth" [max]="today" />
          </arkaa-field>
          <arkaa-field label="Age" hint="Enter the date of birth or the age in years">
            <input arkaaInput inputmode="numeric" formControlName="ageYears" autocomplete="off" />
          </arkaa-field>
          <arkaa-field
            label="Gender"
            [required]="true"
            hint="No default: choose one"
            [messages]="{ required: 'Choose a gender' }"
          >
            <select arkaaInput formControlName="gender">
              <option value="">Select</option>
              @for (g of genders; track g.value) {
                <option [value]="g.value">{{ g.label }}</option>
              }
            </select>
          </arkaa-field>
          <arkaa-field label="Marital status">
            <select arkaaInput formControlName="maritalStatus">
              @for (m of maritalStatuses; track m.value) {
                <option [value]="m.value">{{ m.label }}</option>
              }
            </select>
          </arkaa-field>
          <arkaa-field label="Relation">
            <select arkaaInput formControlName="relationType">
              @for (r of relations; track r.value) {
                <option [value]="r.value">{{ r.label }}</option>
              }
            </select>
          </arkaa-field>
          <arkaa-field label="Relation name">
            <input arkaaInput formControlName="relationName" autocomplete="off" />
          </arkaa-field>
        </fieldset>
        <fieldset class="m-0 grid gap-4 border-0 border-t border-border p-0 pt-4 sm:grid-cols-2">
          <legend class="mb-3 text-section font-semibold">Contact and address</legend>
          <arkaa-field
            label="Primary mobile"
            [required]="true"
            hint="10 digits; checked for existing patients; masked after saving"
            [messages]="{ pattern: 'Enter a 10 digit mobile number' }"
          >
            <input arkaaInput inputmode="tel" formControlName="primaryMobile" autocomplete="off" />
          </arkaa-field>
          <arkaa-field
            label="Secondary mobile"
            [messages]="{ pattern: 'Enter a 10 digit mobile number' }"
          >
            <input
              arkaaInput
              inputmode="tel"
              formControlName="secondaryMobile"
              autocomplete="off"
            />
          </arkaa-field>
          <arkaa-field label="Email">
            <input arkaaInput type="email" formControlName="email" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Guardian name">
            <input arkaaInput formControlName="guardianName" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="House no. and street">
            <input arkaaInput formControlName="addressLine" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Area">
            <input arkaaInput formControlName="area" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Village or town">
            <input arkaaInput formControlName="villageTown" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="District">
            <input arkaaInput formControlName="district" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="State">
            <select arkaaInput formControlName="state">
              @for (st of states; track st.value) {
                <option [value]="st.value">{{ st.label }}</option>
              }
            </select>
          </arkaa-field>
          <arkaa-field
            label="Pincode"
            hint="6 digits"
            [messages]="{ pattern: 'Enter a 6 digit pincode' }"
          >
            <input arkaaInput inputmode="numeric" formControlName="pincode" autocomplete="off" />
          </arkaa-field>
          <label class="flex items-center gap-3 sm:col-span-2">
            <input
              type="checkbox"
              class="size-4 accent-primary"
              formControlName="permanentAddressSameAsPresent"
            />
            <span class="text-body font-semibold">
              Permanent address is the same as present address
            </span>
          </label>
        </fieldset>
        <fieldset class="m-0 grid gap-2 border-0 border-t border-border p-0 pt-4">
          <legend class="mb-3 text-section font-semibold">Identity documents</legend>
          <p class="m-0 text-caption text-text-muted">
            Aadhaar, passport, PAN and ABHA are recorded once the patient record stores them
            encrypted and masked; they are not entered here yet.
          </p>
        </fieldset>
        <fieldset class="m-0 grid gap-4 border-0 border-t border-border p-0 pt-4 sm:grid-cols-2">
          <legend class="mb-3 text-section font-semibold">Demographics</legend>
          <arkaa-field label="Blood group">
            <select arkaaInput formControlName="bloodGroup">
              @for (b of bloodGroups; track b.value) {
                <option [value]="b.value">{{ b.label }}</option>
              }
            </select>
          </arkaa-field>
          <arkaa-field label="Nationality">
            <input arkaaInput formControlName="nationality" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Mother tongue">
            <input arkaaInput formControlName="motherTongue" autocomplete="off" />
          </arkaa-field>
          <arkaa-field label="Occupation">
            <input arkaaInput formControlName="occupation" autocomplete="off" />
          </arkaa-field>
        </fieldset>
        <fieldset class="m-0 grid gap-4 border-0 border-t border-border p-0 pt-4">
          <legend class="mb-3 text-section font-semibold">Clinical flags</legend>
          @for (flag of clinicalFlags; track flag.control) {
            <label class="flex items-start gap-3">
              <input
                type="checkbox"
                class="mt-1 size-4 accent-primary"
                [formControlName]="flag.control"
                [attr.aria-describedby]="flag.hint ? 'flag-' + flag.control + '-hint' : null"
              />
              <span class="grid gap-0.5">
                <span class="text-body font-semibold">{{ flag.label }}</span>
                @if (flag.hint) {
                  <span
                    [id]="'flag-' + flag.control + '-hint'"
                    class="text-caption text-text-muted"
                  >
                    {{ flag.hint }}
                  </span>
                }
              </span>
            </label>
          }
          @if (form.controls.medicoLegal.value) {
            <arkaa-photo-capture formControlName="photo" [required]="true" />
            <arkaa-file-repeater
              formControlName="medicoLegalDocuments"
              label="Medico-legal document"
              [types]="medicoLegalTypes"
            />
          }
          <arkaa-field label="Allergies" hint="Starts the allergy list in the clinical record">
            <textarea arkaaInput rows="3" formControlName="allergies"></textarea>
          </arkaa-field>
        </fieldset>
        <fieldset class="m-0 grid gap-4 border-0 border-t border-border p-0 pt-4 sm:grid-cols-2">
          <legend class="mb-3 text-section font-semibold">Registration fee</legend>
          <arkaa-field label="Registration fee" hint="From Settings, Billing">
            <input arkaaInput readonly [value]="fee().fee" />
          </arkaa-field>
          <arkaa-field
            label="Discount"
            hint="A discount needs a reason and a billing officer's approval"
          >
            <input arkaaInput readonly [value]="fee().discount" />
          </arkaa-field>
          <arkaa-field label="Net payable" hint="Collected at the billing counter">
            <input arkaaInput readonly [value]="fee().netPayable" />
          </arkaa-field>
        </fieldset>
        @if (error()) {
          <p role="alert" class="m-0 text-caption text-error">{{ error() }}</p>
        }
      </form>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="registering.set(false)"
      >
        Cancel
      </button>
      <button drawer-actions arkaaButton type="submit" form="register-patient">
        Register patient
      </button>
    </arkaa-drawer>
  `,
})
export class PatientsPage {
  private readonly store = inject(PatientDirectoryStore);
  protected readonly table = viewChild(DataTable);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(ShellSession);
  private readonly router = inject(Router, { optional: true });
  /** Registering needs PAT.PATIENT.CREATE; without it the list is read-only. */
  protected readonly canRegister = computed(() =>
    this.session.permissions().includes('PAT.PATIENT.CREATE'),
  );

  /** Importing needs PAT.PATIENT.IMPORT (CORE-019); it is not part of front-office registration. */
  protected readonly canImport = computed(() =>
    this.session.permissions().includes('PAT.PATIENT.IMPORT'),
  );
  protected readonly importing = signal(false);
  protected readonly facilityName = computed(
    () => this.session.facilities.current()?.name ?? 'this facility',
  );

  protected readonly genders = GENDER_OPTIONS;
  protected readonly bloodGroups = BLOOD_GROUP_OPTIONS;
  protected readonly titles = TITLE_OPTIONS;
  protected readonly maritalStatuses = MARITAL_STATUS_OPTIONS;
  protected readonly relations = RELATION_OPTIONS;
  protected readonly states = STATE_OPTIONS;
  protected readonly clinicalFlags = CLINICAL_FLAGS;
  protected readonly medicoLegalTypes = MEDICO_LEGAL_DOCUMENT_TYPES;
  protected readonly fee = computed(() => registrationFeeLines(this.store.registrationFee()));
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly registering = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Set once the notice was shown: the next submit registers a new patient on purpose. */
  protected readonly duplicate = signal<{ existing: PatientSummary | null; key: string } | null>(
    null,
  );
  protected readonly duplicateText = computed(() =>
    duplicateNotice(this.duplicate()?.existing ?? null),
  );
  protected readonly form = inject(FormBuilder).nonNullable.group({
    firstName: ['', Validators.required],
    lastName: [''],
    gender: ['', Validators.required],
    dateOfBirth: [''],
    ageYears: ['', Validators.pattern(/^\d{1,3}$/)],
    primaryMobile: ['', [Validators.required, Validators.pattern(/^\s*\d{5}\s?\d{5}\s*$/)]],
    email: ['', Validators.email],
    bloodGroup: [''],
    nationality: [''],
    motherTongue: [''],
    occupation: [''],
    allergies: [''],
    emergency: [false],
    medicoLegal: [false],
    vip: [false],
    permanentAddressSameAsPresent: [true],
    photo: [null as File | null],
    medicoLegalDocuments: [[] as DocumentRow[]],
    title: [''],
    middleName: [''],
    maritalStatus: [''],
    relationType: [''],
    relationName: [''],
    guardianName: [''],
    addressLine: [''],
    area: [''],
    villageTown: [''],
    district: [''],
    state: [''],
    pincode: ['', Validators.pattern(/^\s*\d{6}\s*$/)],
    secondaryMobile: ['', Validators.pattern(/^\s*\d{5}\s?\d{5}\s*$/)],
  });

  /** Entity state comes from the patient domain store, never held here. */
  private readonly patients = computed(() => listablePatients(this.store.entities()));
  protected readonly chip = signal('ALL');
  protected readonly chips = computed(() => patientChips(this.patients()));
  protected readonly crumbs = [{ label: 'Home', link: '/' }, { label: 'Patients' }];
  protected readonly key = (row: PatientRow) => row.id;
  protected readonly name = (row: PatientRow) => row.name;
  protected readonly columns: Column<PatientRow>[] = [
    { key: 'uhid', header: 'UHID' },
    { key: 'name', header: 'Name', sub: 'email' },
    { key: 'ageSex', header: 'Age / Sex' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'bloodGroup', header: 'Blood group' },
    { key: 'registered', header: 'Registered' },
    { key: 'status', header: 'Status', tone: (value) => patientTone(String(value)) },
    { key: 'flags', header: 'Flags', tone: () => flagTone() },
  ];
  protected readonly searchTypes = [
    { code: 'ALL', label: 'Name, UHID or mobile' },
    { code: 'ABHA_NUMBER', label: 'ABHA number' },
  ];
  protected readonly rowActions: MenuItem[] = [{ id: 'open', label: 'Open' }];
  /** One page for the current chip and search text, newest registration first (WEB-030). */
  protected readonly source = async ({ text, cursor, searchType }: TableQuery) => {
    const now = new Date();
    const query = patientSearch(this.chip(), text, now, searchType);
    const page = await this.store.search(query, cursor);
    return {
      rows: listablePatients(page.items).map((p) => patientRow(p, now)),
      nextCursor: page.nextCursor,
    };
  };

  constructor() {
    void this.store.load().then(() => this.table()?.reload());
  }

  protected async open(id: string): Promise<void> {
    await this.router?.navigate(['/patients', id]);
  }

  protected startRegister(): void {
    this.form.reset();
    this.error.set(null);
    this.duplicate.set(null);
    this.registering.set(true);
  }

  protected async register(): Promise<void> {
    if (!this.canRegister()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.error.set(null);
    try {
      const value = this.form.getRawValue();
      // The confirmation holds only for the name and mobile the notice was shown for.
      const key = duplicateKey(value);
      const created = await this.store.register({
        ...toRegistration(value, this.duplicate()?.key === key),
        ...medicoLegalEvidence(value.photo, value.medicoLegalDocuments),
      });
      this.registering.set(false);
      this.toasts.show('success', `${created.firstName} registered with UHID ${created.uhid}`);
      this.table()?.reload();
    } catch (e) {
      if (!(e instanceof PatientDirectoryError)) throw e;
      if (e.code === 'possible-duplicate')
        this.duplicate.set({ existing: e.existing, key: duplicateKey(this.form.getRawValue()) });
      else this.error.set(registrationMessage(e.code));
    }
  }

  protected filter(chip: string): void {
    this.chip.set(chip || 'ALL');
    this.table()?.reload();
  }
}
