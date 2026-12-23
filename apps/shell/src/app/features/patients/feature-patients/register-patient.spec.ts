import type { PatientSummary } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import {
  BLOOD_GROUP_OPTIONS,
  duplicateKey,
  duplicateNotice,
  registrationMessage,
  toRegistration,
} from './register-patient';

const form = {
  firstName: '  Kavya ',
  lastName: '',
  gender: 'FEMALE',
  dateOfBirth: '',
  ageYears: '31',
  primaryMobile: '98765 43210',
  email: '',
  bloodGroup: '',
};

describe('Register patient drawer (DOC-007 12b)', () => {
  it('turns the form into a registration: trimmed, empty fields as not recorded', () => {
    expect(toRegistration(form, false)).toEqual({
      firstName: 'Kavya',
      lastName: null,
      gender: 'FEMALE',
      dateOfBirth: null,
      ageYears: 31,
      primaryMobile: '9876543210',
      email: null,
      bloodGroup: null,
      allowDuplicate: false,
    });
  });

  it('prefers the date of birth over the age and passes the duplicate confirmation', () => {
    const r = toRegistration({ ...form, dateOfBirth: '1968-03-14', bloodGroup: 'B_POS' }, true);
    expect(r).toMatchObject({ dateOfBirth: '1968-03-14', ageYears: null, bloodGroup: 'B_POS' });
    expect(r.allowDuplicate).toBe(true);
  });

  it('says every refusal in words, never as a code', () => {
    for (const code of [
      'first-name-required',
      'mobile-invalid',
      'age-required',
      'date-of-birth-future',
      'possible-duplicate',
    ] as const) {
      const text = registrationMessage(code);
      expect(text).not.toContain('-');
      expect(text.length).toBeGreaterThan(10);
    }
  });

  it('describes the possible existing patient as the design does', () => {
    expect(
      duplicateNotice({
        uhid: '100322',
        firstName: 'Imran',
        lastName: 'Shaikh',
        ageYears: 58,
        dateOfBirth: null,
        gender: 'MALE',
      } as PatientSummary),
    ).toBe('UHID 100322, Imran Shaikh, 58 Y / M has the same mobile number.');
    expect(duplicateNotice(null)).toBe('A patient with the same mobile number and name exists.');
  });

  it('offers blood groups by their written names', () => {
    expect(BLOOD_GROUP_OPTIONS[0]).toEqual({ value: '', label: 'Not recorded' });
    expect(BLOOD_GROUP_OPTIONS.map((o) => o.label)).toContain('AB positive');
  });

  it('binds a duplicate confirmation to the name and mobile it was shown for', () => {
    const shown = duplicateKey({ firstName: ' Imran', primaryMobile: '99000 00043' });
    expect(duplicateKey({ firstName: 'imran', primaryMobile: '9900000043' })).toBe(shown);
    expect(duplicateKey({ firstName: 'Imran', primaryMobile: '9900000044' })).not.toBe(shown);
  });
});
