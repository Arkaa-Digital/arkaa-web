import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DateAgeField, type DateAge } from '../fields/date-age-field';
import { DigitsField } from '../fields/digits-field';
import { Drawer } from './drawer';
import { FormSection } from './form-section';

/** Catalog entry: drawer form with collapsible sections and section error flags. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-drawer-form-demo',
  imports: [DateAgeField, DigitsField, Drawer, FormSection, ReactiveFormsModule],
  template: `
    <button
      type="button"
      class="min-h-10 justify-self-start px-3 text-primary"
      (click)="open.set(true)"
    >
      Open drawer form
    </button>
    <p role="status" class="text-caption">{{ saved() }}</p>
    <arkaa-drawer title="New patient (example)" [(open)]="open">
      <form
        #formElement
        [formGroup]="form"
        class="grid gap-3"
        (ngSubmit)="save()"
        id="drawer-demo-form"
      >
        <arkaa-form-section title="Basic identity" [group]="form.controls.identity">
          <div formGroupName="identity" class="contents">
            <label class="grid gap-1 text-caption font-medium">
              Full name
              <input
                formControlName="name"
                class="min-h-10 rounded border border-border bg-surface px-2 text-body"
              />
            </label>
            <arkaa-date-age-field formControlName="age" [now]="today" />
          </div>
        </arkaa-form-section>
        <arkaa-form-section title="Contact" [group]="form.controls.contact">
          <div formGroupName="contact" class="contents">
            <arkaa-digits-field
              formControlName="mobile"
              kind="mobile"
              label="Primary mobile"
              [required]="true"
            />
            <arkaa-digits-field formControlName="pincode" kind="pincode" label="Pincode" />
          </div>
        </arkaa-form-section>
      </form>
      <ng-container drawer-actions>
        <button type="button" class="min-h-10 px-3" (click)="open.set(false)">Cancel</button>
        <button
          type="submit"
          form="drawer-demo-form"
          class="min-h-10 rounded bg-primary px-3 text-white"
        >
          Save
        </button>
      </ng-container>
    </arkaa-drawer>
  `,
})
export class DrawerFormDemo {
  protected readonly today = () => new Date(2026, 11, 5);
  protected readonly open = signal(false);
  protected readonly saved = signal('');
  private readonly sections = viewChildren(FormSection);
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('formElement');
  protected readonly form = new FormGroup({
    identity: new FormGroup({
      name: new FormControl('', { nonNullable: true, validators: Validators.required }),
      age: new FormControl<DateAge | null>(null),
    }),
    contact: new FormGroup({
      mobile: new FormControl('', { nonNullable: true }),
      pincode: new FormControl('', { nonNullable: true }),
    }),
  });

  protected save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.sections().forEach((section) => section.revealErrors());
      setTimeout(() =>
        this.formElement()
          ?.nativeElement.querySelector<HTMLElement>('input.ng-invalid, .ng-invalid input')
          ?.focus(),
      );
      return;
    }
    this.saved.set(`Saved ${this.form.controls.identity.controls.name.value}`);
    this.form.reset();
    this.open.set(false);
  }
}
