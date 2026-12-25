import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import {
  type ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { formatAmount, parseAmount } from './amount';

/**
 * Rupee amount on a kit input: `<input arkaaInput arkaaAmount formControlName="fee" />`. Right
 * aligned with tabular figures, shown with Indian grouping (`12,34,567.50`) once the user leaves
 * it, held as a number or null. Text that is not an amount stays as typed and is an error.
 */
@Directive({
  selector: 'input[arkaaAmount]',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => AmountInput), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => AmountInput), multi: true },
  ],
  host: {
    class: 'text-right tabular-nums',
    inputmode: 'decimal',
    autocomplete: 'off',
    '(input)': 'typed()',
    '(blur)': 'left()',
  },
})
export class AmountInput implements ControlValueAccessor, Validator {
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: number | null): void {
    this.element.value = formatAmount(value ?? null);
  }
  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.element.disabled = disabled;
  }

  validate(): ValidationErrors | null {
    return Number.isNaN(parseAmount(this.element.value))
      ? { amount: 'Enter an amount in rupees with up to two decimals' }
      : null;
  }

  protected typed() {
    const amount = parseAmount(this.element.value);
    this.onChange(Number.isNaN(amount) ? null : amount);
  }

  protected left() {
    const amount = parseAmount(this.element.value);
    if (amount !== null && !Number.isNaN(amount)) this.element.value = formatAmount(amount);
    this.onTouched();
  }
}
