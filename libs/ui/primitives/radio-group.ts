import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

let nextId = 0;

export interface RadioOption {
  value: string;
  label: string;
}

/**
 * Single choice from a short list (native radio buttons in a fieldset): the legend names the
 * group, arrow keys move between options. `<arkaa-radio-group label="Reason" [options]="…" />`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-radio-group',
  template: `
    <fieldset class="m-0 grid gap-2 border-0 p-0">
      <legend class="mb-1 p-0 text-caption font-medium text-text">
        {{ label() }}
        @if (required()) {
          <span aria-hidden="true" class="text-error">*</span>
        }
      </legend>
      @for (option of options(); track option.value) {
        <label class="flex items-center gap-2 text-body">
          <input
            type="radio"
            class="size-4 accent-primary"
            [name]="name"
            [value]="option.value"
            [checked]="value() === option.value"
            [disabled]="disabled()"
            (change)="value.set(option.value)"
          />
          {{ option.label }}
        </label>
      }
    </fieldset>
  `,
})
export class RadioGroup {
  readonly label = input.required<string>();
  readonly options = input.required<readonly RadioOption[]>();
  readonly required = input(false);
  readonly disabled = input(false);
  readonly value = model<string | null>(null);
  protected readonly name = `arkaa-radio-${nextId++}`;
}
