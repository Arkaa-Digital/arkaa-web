import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AmountInput } from '../fields/amount-input';
import { DateInput } from '../fields/date-input';
import { Field, FieldInput } from '../form/field';
import { PageHeader } from '../primitives/page-header';

/**
 * WEB-033 `/kit/forms`: the text controls, amount and date field in every designed state
 * (standard 04 §4), as they render in the current density, text size and theme.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-kit-forms',
  imports: [ReactiveFormsModule, PageHeader, Field, FieldInput, AmountInput, DateInput],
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
          <arkaa-field label="Department" [required]="true">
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
  });

  constructor() {
    // The gallery shows the error state as a user sees it after leaving the field empty.
    this.form.controls.required.markAsTouched();
  }
}
