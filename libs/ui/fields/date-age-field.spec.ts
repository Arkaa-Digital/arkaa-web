import { Injector, input, runInInjectionContext } from '@angular/core';
import { FormControl } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { type DateAge, DateAgeField } from './date-age-field';

const TODAY = new Date(2026, 11, 8);

/** Binds a fixed "today" and exposes the protected state and handlers to the test. */
function field(required = false) {
  class Bound extends DateAgeField {
    override readonly required = input(required);
    override readonly now = input<() => Date>(() => TODAY);
    readonly state = {
      value: this.value,
      error: this.error,
      today: this.today,
      disabled: this.disabled,
    };
    date(text: string) {
      this.setDate(text);
    }
    age(key: 'years' | 'months' | 'days', value: number) {
      this.setAge(key, value);
    }
    leave() {
      this.touch();
    }
  }
  const bound = runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
  const changed = vi.fn<(value: DateAge) => void>();
  bound.registerOnChange(changed);
  return { bound, changed };
}

describe('DateAgeField', () => {
  it('fills the age from the date of birth', () => {
    const { bound, changed } = field();
    expect(bound.state.today()).toBe('2026-12-08');
    bound.date('2020-10-01');
    expect(bound.state.value()).toEqual({
      dateOfBirth: '2020-10-01',
      years: 6,
      months: 2,
      days: 7,
      estimated: false,
    });
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('estimates the date of birth from the age', () => {
    const { bound } = field();
    bound.age('years', 40);
    bound.age('months', 3);
    expect(bound.state.value()).toEqual({
      dateOfBirth: '1986-09-08',
      years: 40,
      months: 3,
      days: 0,
      estimated: true,
    });
    bound.age('days', Number.NaN);
    expect(bound.state.value().days).toBe(0);
  });

  it('rejects a future date of birth and an out-of-range age once touched', () => {
    const { bound } = field();
    bound.date('2027-01-01');
    expect(bound.state.error()).toBeNull();
    bound.leave();
    expect(bound.state.error()).toBe('Date of birth cannot be in the future');
    bound.age('years', 0);
    bound.age('months', 12);
    expect(bound.state.value().dateOfBirth).toBeNull();
    expect(bound.state.error()).toBe('Age in months must be 0 to 11');
    bound.date('');
    expect(bound.state.error()).toBeNull();
  });

  it('requires a date or an age when required', () => {
    const { bound } = field(true);
    const touched = vi.fn();
    bound.registerOnTouched(touched);
    const control = new FormControl<DateAge | null>(null);
    expect(bound.validate(control)).toEqual({ dateAge: 'Enter the date of birth or the age' });
    control.markAsTouched();
    expect(bound.state.error()).toBe('Enter the date of birth or the age');
    bound.leave();
    expect(touched).toHaveBeenCalled();
    bound.writeValue({
      dateOfBirth: '1990-01-01',
      years: 36,
      months: 11,
      days: 7,
      estimated: false,
    });
    expect(bound.validate(control)).toBeNull();
    bound.writeValue(null);
    expect(bound.state.value().dateOfBirth).toBeNull();
    bound.setDisabledState(true);
    expect(bound.state.disabled()).toBe(true);
  });
});
