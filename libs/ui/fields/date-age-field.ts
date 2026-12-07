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
import { type Age, ageFrom, dobFromAge, validateAge } from './rules';

export interface DateAge extends Age {
  /** ISO date (yyyy-mm-dd) or null when unknown. */
  dateOfBirth: string | null;
  /** True when the date of birth was estimated from the age. */
  estimated: boolean;
}

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parse = (value: string) => {
  const [y = 0, m = 1, d = 1] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const EMPTY: DateAge = { dateOfBirth: null, years: 0, months: 0, days: 0, estimated: false };
let nextId = 0;

/** Date of birth with age in years, months and days; either side fills the other. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-date-age-field',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateAgeField), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateAgeField), multi: true },
  ],
  template: `
    <fieldset class="grid gap-1" [disabled]="disabled()">
      <legend class="text-caption font-medium">
        {{ label() }}
        @if (required()) {
          <span aria-hidden="true" class="text-error">*</span>
        }
      </legend>
      <div class="flex flex-wrap items-end gap-2">
        <label class="grid gap-1 text-caption">
          Date of birth
          <input
            type="date"
            class="min-h-10 rounded border border-border bg-surface px-2"
            [max]="today()"
            [value]="value().dateOfBirth ?? ''"
            (change)="setDate($any($event.target).value)"
            (blur)="touch()"
            [attr.aria-describedby]="error() ? id + '-error' : null"
          />
        </label>
        @for (part of parts; track part.key) {
          <label class="grid gap-1 text-caption">
            {{ part.label }}
            <input
              type="number"
              min="0"
              [max]="part.max"
              class="min-h-10 w-20 rounded border border-border bg-surface px-2 tabular-nums"
              [value]="
                value().dateOfBirth || value().years || value().months || value().days
                  ? value()[part.key]
                  : ''
              "
              (input)="setAge(part.key, $any($event.target).valueAsNumber)"
              (blur)="touch()"
            />
          </label>
        }
        @if (value().estimated) {
          <span class="text-caption text-text-muted">Estimated from age</span>
        }
      </div>
      @if (error()) {
        <p [id]="id + '-error'" role="alert" class="text-caption text-error">{{ error() }}</p>
      }
    </fieldset>
  `,
})
export class DateAgeField implements ControlValueAccessor, Validator {
  readonly label = input('Date of birth or age');
  readonly required = input(false);
  /** Injected for tests; defaults to the current day. */
  readonly now = input<() => Date>(() => new Date());

  protected readonly id = `arkaa-date-age-${nextId++}`;
  protected readonly parts = [
    { key: 'years', label: 'Years', max: 150 },
    { key: 'months', label: 'Months', max: 11 },
    { key: 'days', label: 'Days', max: 30 },
  ] as const;
  protected readonly value = signal<DateAge>(EMPTY);
  protected readonly touched = signal(false);
  private readonly follower = new TouchedFollower(this.touched, inject(DestroyRef));
  protected readonly disabled = signal(false);
  protected readonly today = computed(() => iso(this.now()()));
  protected readonly error = computed(() => (this.touched() ? this.problem(this.value()) : null));

  private onChange: (value: DateAge) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected setDate(text: string) {
    if (!text) return this.update(EMPTY);
    const age = ageFrom(parse(text), this.now()());
    this.update(
      age
        ? { dateOfBirth: text, ...age, estimated: false }
        : { ...EMPTY, dateOfBirth: text, years: -1 },
    );
  }

  protected setAge(key: keyof Age, entered: number) {
    const age = { years: this.value().years, months: this.value().months, days: this.value().days };
    age[key] = Number.isNaN(entered) ? 0 : entered;
    const valid = validateAge(age) === null;
    this.update({
      ...age,
      dateOfBirth: valid ? iso(dobFromAge(age, this.now()())) : null,
      estimated: valid,
    });
  }

  protected touch() {
    this.touched.set(true);
    this.onTouched();
  }

  private update(value: DateAge) {
    this.value.set(value);
    this.onChange(value);
  }

  private problem(value: DateAge): string | null {
    if (value.dateOfBirth && value.years < 0) return 'Date of birth cannot be in the future';
    if (!value.dateOfBirth && !value.years && !value.months && !value.days) {
      return this.required() ? 'Enter the date of birth or the age' : null;
    }
    return validateAge(value);
  }

  writeValue(value: DateAge | null): void {
    this.value.set(value ?? EMPTY);
  }
  registerOnChange(fn: (value: DateAge) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
  validate(control: AbstractControl<DateAge | null>): ValidationErrors | null {
    this.follower.follow(control);
    const problem = this.problem(this.value());
    return problem ? { dateAge: problem } : null;
  }
}
