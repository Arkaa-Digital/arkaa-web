import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  ElementRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgControl } from '@angular/forms';
import { Icon } from '../primitives/icon';
import { fieldError } from './form-rules';

let nextId = 0;

/**
 * Field wrapper: label, optional hint and one error line under a projected `arkaaInput` control.
 * The control gets the id, aria-describedby and aria-invalid from here; errors show once touched.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-field',
  imports: [Icon],
  host: { class: 'grid gap-1 content-start' },
  template: `
    <label [id]="id + '-label'" [for]="id" class="text-label font-medium text-text">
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
      <p
        [id]="id + '-error'"
        class="m-0 flex items-start gap-1 text-caption text-error"
        role="alert"
      >
        <arkaa-icon name="error-circle" [size]="14" class="mt-px" />{{ text }}
      </p>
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

/**
 * Kit control states (standard 04 §4): hover strengthens the border; focus draws the primary
 * border and a 3 px soft ring with box-shadow in 120 ms, never the browser outline and never a
 * thicker border, so nothing moves; an invalid control keeps an error border and ring; disabled is
 * muted; `readonly` (view mode) drops the border but keeps the box, so switching modes moves
 * nothing.
 */
export const CONTROL_STATES =
  'arkaa-control w-full rounded-control border border-border bg-surface text-body text-text ' +
  'transition-[border-color,box-shadow] duration-(--motion-fast) ease-(--ease-standard) ' +
  'outline-none focus:outline-none focus-visible:outline-none hover:border-border-strong ' +
  'focus:border-primary focus:ring-3 focus:ring-primary/18 ' +
  'aria-invalid:border-error aria-invalid:ring-3 aria-invalid:ring-error/16 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-text-subtle ' +
  'disabled:hover:border-border ' +
  '[&[readonly]]:border-transparent [&[readonly]]:bg-transparent [&[readonly]]:ring-0 [&[readonly]]:hover:border-transparent ' +
  // A read-only control still shows keyboard focus (standard 04 §11): the kit 2 px outline.
  '[&[readonly]]:focus-visible:outline-2 [&[readonly]]:focus-visible:outline-offset-2 ' +
  '[&[readonly]]:focus-visible:outline-primary [&[readonly]]:focus-visible:outline-solid';

/** Box of a single-line control: control height of the density; a textarea grows instead. */
export function controlClasses(tag: string): string {
  const box = tag === 'textarea' ? 'min-h-20 px-3 py-1.5' : 'h-(--size-control) px-3 py-0';
  return `${CONTROL_STATES} ${box}`;
}

/**
 * Keeps the field's error line in step with a form control: status and touch changes of the
 * control are written to the field. Call in an injection context.
 */
export function followControl(field: Field | null, ngControl: NgControl | null): () => void {
  const sync = () => {
    const control = ngControl?.control;
    if (!control || !field) return;
    field.state.set({ errors: control.errors, touched: control.touched });
  };
  // Without a field or a form control there is nothing to follow.
  if (!field || !ngControl) return sync;
  effect((onCleanup) => {
    const control = ngControl.control;
    if (!control) return;
    sync();
    const subscription = control.events.subscribe(() => sync());
    onCleanup(() => subscription.unsubscribe());
  });
  return sync;
}

/** Kit styling and wiring for a native control inside `arkaa-field`. */
@Directive({
  selector: 'input[arkaaInput], select[arkaaInput], textarea[arkaaInput]',
  host: {
    '[class]': 'classes',
    '[id]': 'field?.id',
    '[attr.aria-describedby]': 'field?.describedBy()',
    '[attr.aria-invalid]': 'field?.error() ? true : null',
    '[attr.aria-required]': 'field?.required() || null',
    '(blur)': 'sync()',
  },
})
export class FieldInput {
  protected readonly field = inject(Field, { optional: true });
  protected readonly classes = controlClasses(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.tagName.toLowerCase(),
  );
  protected readonly sync = followControl(
    this.field,
    inject(NgControl, { optional: true, self: true }),
  );
}
