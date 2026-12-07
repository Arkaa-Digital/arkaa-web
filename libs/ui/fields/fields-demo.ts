import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DateAgeField, type DateAge } from './date-age-field';
import { DigitsField } from './digits-field';
import { type DocumentRow, FileRepeater } from './file-repeater';
import { PhotoCapture } from './photo-capture';

/** Catalog entry: field components bound to a reactive form, with the form value shown. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-fields-demo',
  imports: [DateAgeField, DigitsField, FileRepeater, JsonPipe, PhotoCapture, ReactiveFormsModule],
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
      <arkaa-photo-capture formControlName="photo" />
      <arkaa-file-repeater
        formControlName="documents"
        [types]="documentTypes"
        class="sm:col-span-2"
      />
    </form>
    <p class="text-caption">Form valid: {{ form.valid }}</p>
    <pre class="overflow-x-auto text-caption" data-testid="field-values">{{
      summary() | json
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
    photo: new FormControl<File | null>(null),
    documents: new FormControl<DocumentRow[]>([]),
  });
  protected readonly documentTypes = [
    { code: 'AADHAAR', label: 'Aadhaar' },
    { code: 'MLC', label: 'MLC Document' },
    { code: 'OTHER', label: 'Other' },
  ];

  /** Form value with files shown as name, type and size. */
  protected summary() {
    const file = (f: File | null) => f && { name: f.name, type: f.type, size: f.size };
    const value = this.form.getRawValue();
    return {
      ...value,
      photo: file(value.photo),
      documents: value.documents?.map((row) => ({ ...row, file: file(row.file) })),
    };
  }
}
