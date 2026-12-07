import { Injector, input, runInInjectionContext } from '@angular/core';
import { FormControl } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { DigitsField } from './digits-field';
import type { DigitFieldKind } from './rules';

/** Binds the inputs and exposes the protected state and handlers to the test. */
function field(kind: DigitFieldKind, required = false) {
  class Bound extends DigitsField {
    override readonly kind = input<DigitFieldKind>(kind);
    override readonly label = input('Mobile');
    override readonly required = input(required);
    readonly state = { display: this.display, error: this.error, disabled: this.disabled };
    typeText(text: string) {
      const element = { value: text } as HTMLInputElement;
      this.type(element);
      return element.value;
    }
    focus() {
      this.focused.set(true);
    }
    blur() {
      this.leave();
    }
  }
  return runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
}

describe('DigitsField', () => {
  it('keeps only digits up to the field length and reports them', () => {
    const mobile = field('mobile');
    const changed = vi.fn();
    mobile.registerOnChange(changed);
    expect(mobile.typeText('98-765 43210 99')).toBe('9876543210');
    expect(changed).toHaveBeenCalledWith('9876543210');
    expect(mobile.state.display()).toBe('9876543210');
  });

  it('masks an Aadhaar number except while the field has focus', () => {
    const aadhaar = field('aadhaar');
    aadhaar.writeValue('123456785678');
    expect(aadhaar.state.display()).toBe('XXXX XXXX 5678');
    aadhaar.focus();
    expect(aadhaar.state.display()).toBe('123456785678');
    aadhaar.blur();
    expect(aadhaar.state.display()).toBe('XXXX XXXX 5678');
  });

  it('shows messages only after the field was left', () => {
    const pincode = field('pincode', true);
    const touched = vi.fn();
    pincode.registerOnTouched(touched);
    expect(pincode.state.error()).toBeNull();
    pincode.blur();
    expect(touched).toHaveBeenCalled();
    expect(pincode.state.error()).toBe('Mobile is required');
    pincode.typeText('5600');
    expect(pincode.state.error()).toBe('Enter a 6-digit pincode');
    pincode.typeText('560001');
    expect(pincode.state.error()).toBeNull();
  });

  it('validates the bound control and follows its touched state', () => {
    const required = field('mobile', true);
    const control = new FormControl<string>('', { nonNullable: true });
    expect(required.validate(control)).toEqual({ required: true });
    control.setValue('12345');
    expect(required.validate(control)).toEqual({ mobile: true });
    control.setValue('9876543210');
    expect(required.validate(control)).toBeNull();
    control.markAsTouched();
    expect(required.state.error()).toBe('Mobile is required');
    control.markAsUntouched();
    expect(required.state.error()).toBeNull();
    expect(field('mobile').validate(new FormControl(''))).toBeNull();
  });

  it('writes null as empty and follows the disabled state', () => {
    const mobile = field('mobile');
    mobile.writeValue(null);
    expect(mobile.state.display()).toBe('');
    mobile.setDisabledState(true);
    expect(mobile.state.disabled()).toBe(true);
  });
});
