import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { CHOICE_ROW, Check } from './choice';

export interface RadioOption {
  value: string;
  label: string;
}

let nextGroup = 0;

/** A labelled group of radio buttons (one choice), e.g. the reason for a reprint. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-radio-group',
  imports: [Check],
  template: `
    <fieldset class="m-0 grid border-0 p-0">
      <legend class="mb-1 p-0 text-label font-medium text-text">
        {{ label() }}
        @if (required()) {
          <span aria-hidden="true" class="text-error">*</span>
        }
      </legend>
      @for (option of options(); track option.value) {
        <label [class]="row">
          <input
            type="radio"
            arkaaCheck
            [name]="name"
            [value]="option.value"
            [checked]="value() === option.value"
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
  readonly value = model<string | null>(null);
  protected readonly name = `arkaa-radio-${nextGroup++}`;
  protected readonly row = CHOICE_ROW;
}
