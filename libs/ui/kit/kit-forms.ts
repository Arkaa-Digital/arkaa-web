import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AmountInput } from '../fields/amount-input';
import { DateInput } from '../fields/date-input';
import { CHOICE_ROW, Check } from '../fields/choice';
import { RadioGroup } from '../fields/radio-group';
import { SearchField } from '../fields/search-field';
import { Select } from '../fields/select';
import type { SelectOption } from '../fields/select-options';
import { Field, FieldInput } from '../form/field';
import { Button } from '../primitives/button';
import { Icon } from '../primitives/icon';
import { PageHeader } from '../primitives/page-header';
import { Switch } from '../primitives/switch';

/** Forty sample departments: more than ten, so the list offers a search box. */
const DEPARTMENTS = [
  'Accident and emergency',
  'Anaesthesiology',
  'Audiology',
  'Biochemistry',
  'Cardiac surgery',
  'Cardiology',
  'Dental',
  'Dermatology',
  'Dietetics',
  'Endocrinology',
  'Gastroenterology',
  'General medicine',
  'General surgery',
  'Geriatrics',
  'Gynaecology',
  'Haematology',
  'Infectious diseases',
  'Intensive care',
  'Microbiology',
  'Nephrology',
  'Neurology',
  'Neurosurgery',
  'Nuclear medicine',
  'Obstetrics',
  'Oncology',
  'Ophthalmology',
  'Orthopaedics',
  'Otorhinolaryngology',
  'Paediatric cardiology',
  'Paediatrics',
  'Pathology',
  'Physical medicine',
  'Plastic surgery',
  'Psychiatry',
  'Pulmonology',
  'Radiology',
  'Rheumatology',
  'Transfusion medicine',
  'Urology',
  'Vascular surgery',
];

/**
 * WEB-033 `/kit/forms`: the text controls, amount and date field in every designed state
 * (standard 04 §4), as they render in the current density, text size and theme.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-kit-forms',
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Field,
    FieldInput,
    AmountInput,
    DateInput,
    Select,
    Check,
    RadioGroup,
    Switch,
    SearchField,
    Button,
    Icon,
  ],
  template: `
    <arkaa-page-header title="Form controls" />
    <form [formGroup]="form" class="grid max-w-[1080px] gap-8" (submit)="$event.preventDefault()">
      <section aria-labelledby="kit-text">
        <h2 id="kit-text" class="mb-3 text-section font-semibold">Text input</h2>
        <div
          class="grid gap-x-(--space-field-x) gap-y-(--space-field-y) sm:grid-cols-2 xl:grid-cols-3"
        >
          <arkaa-field label="Empty" hint="Hint text in caption style">
            <input arkaaInput formControlName="empty" placeholder="98765 43210" />
          </arkaa-field>
          <arkaa-field label="Filled">
            <input arkaaInput formControlName="filled" />
          </arkaa-field>
          <arkaa-field label="Ward name" [required]="true">
            <input arkaaInput formControlName="required" />
          </arkaa-field>
          <arkaa-field label="Disabled">
            <input arkaaInput formControlName="disabled" />
          </arkaa-field>
          <arkaa-field label="Read-only">
            <input arkaaInput formControlName="readonly" [readOnly]="true" />
          </arkaa-field>
          <arkaa-field label="Number">
            <input arkaaInput type="number" formControlName="number" class="tabular-nums" />
          </arkaa-field>
        </div>
      </section>
      <section aria-labelledby="kit-amount">
        <h2 id="kit-amount" class="mb-3 text-section font-semibold">Amount and date</h2>
        <div
          class="grid gap-x-(--space-field-x) gap-y-(--space-field-y) sm:grid-cols-2 xl:grid-cols-3"
        >
          <arkaa-field label="Amount (INR)" hint="Up to two decimals">
            <input arkaaInput arkaaAmount formControlName="amount" />
          </arkaa-field>
          <arkaa-field label="Date of visit" [required]="true">
            <arkaa-date-input formControlName="date" />
          </arkaa-field>
          <arkaa-field label="Date, read-only">
            <arkaa-date-input formControlName="dateReadonly" [readonly]="true" />
          </arkaa-field>
        </div>
      </section>
      <section aria-labelledby="kit-select">
        <h2 id="kit-select" class="mb-3 text-section font-semibold">Select</h2>
        <div
          class="grid gap-x-(--space-field-x) gap-y-(--space-field-y) sm:grid-cols-2 xl:grid-cols-3"
        >
          <arkaa-field label="Gender">
            <arkaa-select formControlName="gender" [options]="genders" />
          </arkaa-field>
          <arkaa-field label="Department" hint="Type to search">
            <arkaa-select formControlName="department" [options]="departments" />
          </arkaa-field>
          <arkaa-field label="Clinics">
            <arkaa-select formControlName="clinics" [options]="clinics" [multiple]="true" />
          </arkaa-field>
          <arkaa-field label="Select, disabled">
            <arkaa-select formControlName="selectDisabled" [options]="genders" />
          </arkaa-field>
        </div>
      </section>
      <section aria-labelledby="kit-search">
        <h2 id="kit-search" class="mb-3 text-section font-semibold">Search field</h2>
        <arkaa-search-field
          class="max-w-[360px]"
          label="Search patients"
          placeholder="Search name, UHID or mobile"
          [(value)]="search"
        />
      </section>
      <section aria-labelledby="kit-choice">
        <h2 id="kit-choice" class="mb-3 text-section font-semibold">Checkbox, radio and switch</h2>
        <div class="grid gap-x-(--space-field-x) gap-y-(--space-field-y) sm:grid-cols-3">
          <fieldset class="m-0 grid border-0 p-0">
            <legend class="mb-1 p-0 text-label font-medium">Checkbox</legend>
            <label [class]="row"><input type="checkbox" arkaaCheck /> Unchecked</label>
            <label [class]="row"
              ><input type="checkbox" arkaaCheck formControlName="agreed" /> Checked</label
            >
            <label [class]="row"
              ><input type="checkbox" arkaaCheck [indeterminate]="true" /> Some selected</label
            >
            <label [class]="row"><input type="checkbox" arkaaCheck disabled /> Disabled</label>
            <label [class]="row"
              ><input type="checkbox" arkaaCheck disabled checked /> Disabled, checked</label
            >
          </fieldset>
          <arkaa-radio-group label="Visit type" [options]="visitTypes" [(value)]="visitType" />
          <fieldset class="m-0 grid content-start gap-2 border-0 p-0">
            <legend class="mb-1 p-0 text-label font-medium">Switch</legend>
            <span class="flex min-h-8 items-center gap-2"
              ><arkaa-switch label="Email alerts" [(checked)]="alerts" /> Email alerts</span
            >
            <span class="flex min-h-8 items-center gap-2"
              ><arkaa-switch label="SMS alerts" /> SMS alerts</span
            >
          </fieldset>
        </div>
      </section>
      <section aria-labelledby="kit-buttons">
        <h2 id="kit-buttons" class="mb-3 text-section font-semibold">Buttons</h2>
        <div class="flex flex-wrap items-center gap-2">
          <button arkaaButton type="button">Primary</button>
          <button arkaaButton type="button" variant="secondary">Secondary</button>
          <button arkaaButton type="button" variant="tertiary">Tertiary</button>
          <button arkaaButton type="button" variant="danger">Danger</button>
          <button arkaaButton type="button" variant="secondary" [iconOnly]="true" label="Refresh">
            <arkaa-icon name="refresh" [size]="16" />
          </button>
          <button arkaaButton type="button" [disabled]="true">Disabled</button>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button arkaaButton type="button" size="compact">Small primary</button>
          <button arkaaButton type="button" size="compact" variant="secondary">
            <arkaa-icon name="add" [size]="16" /> Small secondary
          </button>
          <button
            arkaaButton
            type="button"
            size="compact"
            variant="secondary"
            [iconOnly]="true"
            label="More actions"
          >
            <arkaa-icon name="more" [size]="16" />
          </button>
          <button arkaaButton type="button" [busy]="saving()" (click)="save()">Save changes</button>
          <span class="text-caption text-text-muted" aria-live="polite"
            >Saved {{ saves() }} times</span
          >
        </div>
      </section>
      <section aria-labelledby="kit-textarea">
        <h2 id="kit-textarea" class="mb-3 text-section font-semibold">Text area</h2>
        <div class="grid gap-x-(--space-field-x) gap-y-(--space-field-y) sm:grid-cols-2">
          <arkaa-field label="Notes" hint="Up to 500 characters">
            <textarea arkaaInput formControlName="notes"></textarea>
          </arkaa-field>
        </div>
      </section>
    </form>
  `,
})
export class KitForms {
  protected readonly form = new FormGroup({
    empty: new FormControl(''),
    filled: new FormControl('Cardiology'),
    required: new FormControl('', Validators.required),
    disabled: new FormControl({ value: 'Not editable here', disabled: true }),
    readonly: new FormControl('OPD-000124'),
    number: new FormControl(12),
    amount: new FormControl<number | null>(1234567.5),
    date: new FormControl<string | null>(null, Validators.required),
    dateReadonly: new FormControl<string | null>('2026-12-05'),
    notes: new FormControl(''),
    gender: new FormControl<string | null>(null),
    department: new FormControl<string | null>('cardiology'),
    clinics: new FormControl<string[]>(['general', 'dental']),
    selectDisabled: new FormControl<string | null>({ value: 'female', disabled: true }),
    agreed: new FormControl(true),
  });
  protected readonly genders: SelectOption[] = [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
    { value: 'other', label: 'Other' },
    { value: 'unknown', label: 'Not known', disabled: true },
  ];
  protected readonly departments: SelectOption[] = DEPARTMENTS.map((label) => ({
    value: label.toLocaleLowerCase().replace(/[^a-z]+/g, '-'),
    label,
  }));
  protected readonly clinics: SelectOption[] = [
    { value: 'general', label: 'General medicine' },
    { value: 'dental', label: 'Dental' },
    { value: 'eye', label: 'Eye' },
    { value: 'skin', label: 'Skin' },
  ];

  protected readonly row = CHOICE_ROW;
  protected readonly search = signal('');
  protected readonly alerts = signal(true);
  protected readonly visitType = signal<string | null>('new');
  protected readonly visitTypes = [
    { value: 'new', label: 'New visit' },
    { value: 'follow-up', label: 'Follow-up' },
  ];
  protected readonly saving = signal(false);
  protected readonly saves = signal(0);

  /** Shows the busy state: the button keeps its width and ignores clicks for two seconds. */
  protected save() {
    this.saves.update((n) => n + 1);
    this.saving.set(true);
    setTimeout(() => this.saving.set(false), 2000);
  }

  constructor() {
    // The gallery shows the error state as a user sees it after leaving the field empty.
    this.form.controls.required.markAsTouched();
  }
}
