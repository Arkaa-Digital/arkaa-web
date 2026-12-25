import { Injector, input, runInInjectionContext } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { RadioGroup, type RadioOption } from './radio-group';

const REASONS: readonly RadioOption[] = [
  { value: 'LOST', label: 'Lost' },
  { value: 'DAMAGED', label: 'Damaged' },
];

/** Binds the inputs and exposes the protected group name to the test. */
function group(required = false) {
  class Bound extends RadioGroup {
    override readonly label = input('Reason');
    override readonly options = input<readonly RadioOption[]>(REASONS);
    override readonly required = input(required);
    get groupName() {
      return this.name;
    }
  }
  return runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
}

describe('RadioGroup', () => {
  it('starts with nothing selected and is optional by default', () => {
    const reasons = group();
    expect(reasons.value()).toBeNull();
    expect(reasons.required()).toBe(false);
  });

  it('keeps the selected option and replaces it on a new choice', () => {
    const reasons = group(true);
    expect(reasons.required()).toBe(true);
    reasons.value.set('LOST');
    expect(reasons.value()).toBe('LOST');
    reasons.value.set('DAMAGED');
    expect(reasons.value()).toBe('DAMAGED');
  });

  it('gives every group its own name so two groups never share a selection', () => {
    expect(group().groupName).not.toBe(group().groupName);
  });
});
