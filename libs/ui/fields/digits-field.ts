import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import {
  type AbstractControl,
  type ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { TouchedFollower } from './touched';
import { DIGIT_FIELDS, type DigitFieldKind, maskDigits } from './rules';

let nextId = 0;

/** Mobile (+91, 10 digits), pincode (6 digits) or masked ID (Aadhaar, 12 digits, shown masked). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-digits-field',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DigitsField), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DigitsField), multi: true },
  ],
  template: `
    <div class="grid gap-1">
      <label [for]="id" class="text-caption font-medium">
        {{ label() }}
        @if (required()) {
          <span aria-hidden="true" class="text-error">*</span>
        }
      </label>
      <div
        class="flex min-h-10 items-center rounded border border-border bg-surface focus-within:border-primary"
      >
        @if (field().prefix) {
          <span class="px-2 text-text-muted">{{ field().prefix }}</span>
        }
        <input
          [id]="id"
          class="min-w-0 flex-1 bg-transparent px-2 py-2 tabular-nums outline-none"
          inputmode="numeric"
          autocomplete="off"
          [attr.aria-required]="required()"
          [attr.aria-invalid]="error() !== null"
          [attr.aria-describedby]="error() ? id + '-error' : null"
          [disabled]="disabled()"
          [value]="display()"
          (focus)="focused.set(true)"
          (blur)="leave()"
          (input)="type($any($event.target))"
        />
      </div>
      @if (error()) {
        <p [id]="id + '-error'" class="text-caption text-error">{{ error() }}</p>
      }
    </div>
  `,
})
export class DigitsField implements ControlValueAccessor, Validator {
  readonly kind = input.required<DigitFieldKind>();
  readonly label = input.required<string>();
  readonly required = input(false);

  protected readonly id = `arkaa-digits-${nextId++}`;
  protected readonly field = computed(() => DIGIT_FIELDS[this.kind()]);
  protected readonly value = signal('');
  protected readonly focused = signal(false);
  protected readonly touched = signal(false);
  private readonly follower = new TouchedFollower(this.touched, inject(DestroyRef));
  protected readonly disabled = signal(false);
  protected readonly display = computed(() =>
    this.field().masked && !this.focused() ? maskDigits(this.value()) : this.value(),
  );
  protected readonly error = computed(() => {
    if (!this.touched()) return null;
    const value = this.value();
    if (!value) return this.required() ? `${this.label()} is required` : null;
    return this.field().valid(value) ? null : this.field().message;
  });

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected type(element: HTMLInputElement) {
    const digits = element.value.replace(/\D/g, '').slice(0, this.field().length);
    element.value = digits;
    this.value.set(digits);
    this.onChange(digits);
  }

  protected leave() {
    this.focused.set(false);
    this.touched.set(true);
    this.onTouched();
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }
  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
  validate(control: AbstractControl<string>): ValidationErrors | null {
    this.follower.follow(control);
    const value = control.value ?? '';
    if (!value) return this.required() ? { required: true } : null;
    return this.field().valid(value) ? null : { [this.kind()]: true };
  }
}
