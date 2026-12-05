import { JsonPipe } from '@angular/common';
import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DateAgeField, type DateAge } from './date-age-field';
import { DigitsField } from './digits-field';

/** Catalog entry: field components bound to a reactive form, with the form value shown. */
@Component({
  selector: 'arkaa-fields-demo',
  imports: [DateAgeField, DigitsField, JsonPipe, ReactiveFormsModule],
  template: `
    <form [formGroup]="form" class="grid gap-4 sm:grid-cols-2" aria-label="Field examples">
      <arkaa-digits-field
        formControlName="mobile"
        kind="mobile"
        label="Primary mobile"
        [required]="true"
      />
      <arkaa-digits-field formControlName="pincode" kind="pincode" label="Pincode" />
      <arkaa-digits-field formControlName="aadhaar" kind="aadhaar" label="Aadhaar number" />
      <arkaa-date-age-field formControlName="age" [required]="true" [now]="today" />
    </form>
    <p class="text-caption">Form valid: {{ form.valid }}</p>
    <pre class="overflow-x-auto text-caption" data-testid="field-values">{{
      form.value | json
    }}</pre>
  `,
})
export class FieldsDemo {
  protected readonly today = () => new Date(2026, 11, 5);
  protected readonly form = new FormGroup({
    mobile: new FormControl(''),
    pincode: new FormControl(''),
    aadhaar: new FormControl(''),
    age: new FormControl<DateAge | null>(null),
  });
}
