import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgControl } from '@angular/forms';
import { fieldError } from './form-rules';

let nextId = 0;

/**
 * Field wrapper: label, optional hint and one error line under a projected `arkaaInput` control.
 * The control gets the id, aria-describedby and aria-invalid from here; errors show once touched.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-field',
  host: { class: 'grid gap-1 content-start' },
  template: `
    <label [for]="id" class="text-caption font-medium text-text">
      {{ label() }}
      @if (required()) {
        <span aria-hidden="true" class="text-error">*</span>
      }
    </label>
    <ng-content />
    @if (hint() && !error()) {
      <p [id]="id + '-hint'" class="m-0 text-caption text-text-muted">{{ hint() }}</p>
    }
    @if (error(); as text) {
      <p [id]="id + '-error'" class="m-0 text-caption text-error" role="alert">{{ text }}</p>
    }
  `,
})
export class Field {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly required = input(false);
  /** Screen wording per validator key, e.g. `{ required: 'Choose a facility' }`. */
  readonly messages = input<Record<string, string>>({});
  readonly id = `arkaa-field-${nextId++}`;

  /** Written by the projected control on every status or touch change. */
  readonly state = signal<{ errors: Record<string, unknown> | null; touched: boolean }>({
    errors: null,
    touched: false,
  });
  readonly error = computed(() =>
    fieldError(this.state().errors, this.label(), this.state().touched, this.messages()),
  );
  readonly describedBy = computed(() =>
    this.error() ? `${this.id}-error` : this.hint() ? `${this.id}-hint` : null,
  );
}

/** Kit styling and wiring for a native control inside `arkaa-field`. */
@Directive({
  selector: 'input[arkaaInput], select[arkaaInput], textarea[arkaaInput]',
  host: {
    class:
      'min-h-10 w-full rounded border border-border bg-surface px-3 py-2 text-body text-text ' +
      'outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60 ' +
      'aria-[invalid=true]:border-error',
    '[id]': 'field?.id',
    '[attr.aria-describedby]': 'field?.describedBy()',
    '[attr.aria-invalid]': 'field?.error() ? true : null',
    '[attr.aria-required]': 'field?.required() || null',
    '(blur)': 'sync()',
  },
})
export class FieldInput {
  protected readonly field = inject(Field, { optional: true });
  private readonly control = inject(NgControl, { optional: true, self: true });

  constructor() {
    effect((onCleanup) => {
      const control = this.control?.control;
      if (!control || !this.field) return;
      this.sync();
      const subscription = control.events.subscribe(() => this.sync());
      onCleanup(() => subscription.unsubscribe());
    });
  }

  protected sync() {
    const control = this.control?.control;
    if (!control || !this.field) return;
    this.field.state.set({ errors: control.errors, touched: control.touched });
  }
}
