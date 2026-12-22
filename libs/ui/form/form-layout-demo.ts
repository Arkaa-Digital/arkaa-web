import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { map } from 'rxjs';
import { Toasts } from '../primitives/toaster';
import { Field, FieldInput } from './field';
import type { HasUnsavedChanges } from './form-rules';
import { SaveBar } from './save-bar';

/** Catalog example: two-column field grid, hint and error lines, sticky save bar. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-form-layout-demo',
  imports: [ReactiveFormsModule, Field, FieldInput, SaveBar],
  template: `
    <form
      id="facility-demo"
      class="grid rounded-card border border-border bg-surface"
      [formGroup]="form"
      (ngSubmit)="submit()"
    >
      <div class="grid gap-4 p-4 sm:grid-cols-2">
        <arkaa-field label="Facility name" [required]="true">
          <input arkaaInput formControlName="name" autocomplete="off" />
        </arkaa-field>
        <arkaa-field label="Short name" hint="Shown on wristbands and labels, up to 12 characters">
          <input arkaaInput formControlName="shortName" autocomplete="off" />
        </arkaa-field>
        <arkaa-field
          label="Type"
          [required]="true"
          [messages]="{ required: 'Choose a facility type' }"
        >
          <select arkaaInput formControlName="type">
            <option value="">Choose…</option>
            <option value="hospital">Hospital</option>
            <option value="clinic">Clinic</option>
            <option value="lab">Laboratory</option>
          </select>
        </arkaa-field>
        <arkaa-field label="Contact email">
          <input arkaaInput type="email" formControlName="email" autocomplete="off" />
        </arkaa-field>
      </div>
      <arkaa-save-bar
        form="facility-demo"
        [dirty]="dirty()"
        [saving]="saving()"
        (cancelled)="reset()"
      />
    </form>
  `,
})
export class FormLayoutDemo implements HasUnsavedChanges {
  private readonly toasts = inject(Toasts);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', Validators.required],
    shortName: ['', Validators.maxLength(12)],
    type: ['', Validators.required],
    email: ['', Validators.email],
  });
  protected readonly dirty = toSignal(this.form.valueChanges.pipe(map(() => this.form.dirty)), {
    initialValue: false,
  });
  protected readonly saving = signal(false);

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    setTimeout(() => {
      this.saving.set(false);
      this.form.markAsPristine();
      this.form.updateValueAndValidity();
      this.toasts.show('success', 'Facility saved');
    }, 600);
  }

  protected reset() {
    this.form.reset();
  }
}
