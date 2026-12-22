import { describe, expect, it } from 'vitest';
import { fieldError, leaveAllowed } from './form-rules';

describe('field error text', () => {
  it('says nothing for a valid or untouched field', () => {
    expect(fieldError(null, 'Facility name')).toBeNull();
    expect(fieldError({ required: true }, 'Facility name', false)).toBeNull();
  });

  it('names the field in standard messages', () => {
    expect(fieldError({ required: true }, 'Facility name')).toBe('Enter facility name');
    expect(fieldError({ maxlength: { requiredLength: 80 } }, 'Name')).toBe(
      'Use 80 characters or fewer',
    );
    expect(fieldError({ minlength: { requiredLength: 3 } }, 'Code')).toBe(
      'Use at least 3 characters',
    );
    expect(fieldError({ email: true }, 'Email')).toBe('Enter a valid email address');
  });

  it('prefers a message supplied by the screen or the validator', () => {
    expect(fieldError({ required: true }, 'Name', true, { required: 'Choose a facility' })).toBe(
      'Choose a facility',
    );
    expect(fieldError({ digits: 'Enter a 6-digit pincode' }, 'Pincode')).toBe(
      'Enter a 6-digit pincode',
    );
  });

  it('never shows a validator key to the user', () => {
    expect(fieldError({ customRuleX: true }, 'Name')).toBe('Check name');
  });
});

describe('leaving a form with unsaved changes', () => {
  it('leaves at once when nothing changed', () => {
    let asked = false;
    expect(leaveAllowed({ hasUnsavedChanges: () => false }, () => (asked = true))).toBe(true);
    expect(asked).toBe(false);
  });

  it('asks first when there are unsaved changes', () => {
    expect(leaveAllowed({ hasUnsavedChanges: () => true }, () => false)).toBe(false);
    expect(leaveAllowed({ hasUnsavedChanges: () => true }, () => true)).toBe(true);
  });

  it('leaves screens that do not track changes', () => {
    expect(leaveAllowed(null, () => false)).toBe(true);
    expect(leaveAllowed({}, () => false)).toBe(true);
  });
});
