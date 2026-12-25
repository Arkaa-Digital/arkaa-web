import { ElementRef, Injector, runInInjectionContext } from '@angular/core';
import { FormControl } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { AmountInput } from './amount-input';

class Bound extends AmountInput {
  type(text: string, element: HTMLInputElement) {
    element.value = text;
    this.typed();
  }
  leave() {
    this.left();
  }
}

function amount() {
  const element = { value: '', disabled: false } as HTMLInputElement;
  const injector = Injector.create({
    providers: [{ provide: ElementRef, useValue: new ElementRef(element) }],
  });
  return { element, input: runInInjectionContext(injector, () => new Bound()) };
}

describe('AmountInput', () => {
  it('shows the value with Indian grouping', () => {
    const { element, input } = amount();
    input.writeValue(1234567.5);
    expect(element.value).toBe('12,34,567.50');
    input.writeValue(null);
    expect(element.value).toBe('');
  });

  it('reports the typed amount and groups it when the user leaves', () => {
    const { element, input } = amount();
    const changed = vi.fn();
    const touched = vi.fn();
    input.registerOnChange(changed);
    input.registerOnTouched(touched);
    input.type('250000', element);
    expect(changed).toHaveBeenLastCalledWith(250000);
    input.leave();
    expect(element.value).toBe('2,50,000.00');
    expect(touched).toHaveBeenCalled();
  });

  it('keeps text that is not an amount and reports it as an error', () => {
    const { element, input } = amount();
    const changed = vi.fn();
    input.registerOnChange(changed);
    input.type('12.345', element);
    input.leave();
    expect(element.value).toBe('12.345');
    expect(changed).toHaveBeenLastCalledWith(null);
    expect(input.validate(new FormControl(null))).toEqual({
      amount: 'Enter an amount in rupees with up to two decimals',
    });
    input.type('', element);
    expect(input.validate(new FormControl(null))).toBeNull();
  });

  it('follows the disabled state of the form control', () => {
    const { element, input } = amount();
    input.setDisabledState(true);
    expect(element.disabled).toBe(true);
  });
});
