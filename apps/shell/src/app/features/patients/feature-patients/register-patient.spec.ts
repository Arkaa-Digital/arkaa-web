import type { PatientSummary } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import {
  BLOOD_GROUP_OPTIONS,
  duplicateKey,
  duplicateNotice,
  medicoLegalEvidence,
  registrationFeeLines,
  registrationMessage,
  toRegistration,
  TITLE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  RELATION_OPTIONS,
  STATE_OPTIONS,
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
  title: '',
  middleName: '',
  maritalStatus: '',
  relationType: '',
  relationName: '',
  secondaryMobile: '',
  guardianName: '',
  addressLine: '',
  area: '',
  villageTown: '',
  district: '',
  state: '',
  pincode: '',
  nationality: '',
  motherTongue: '',
  occupation: '',
  allergies: '',
  emergency: false,
  medicoLegal: false,
  vip: false,
  permanentAddressSameAsPresent: true,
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
      title: null,
      middleName: null,
      maritalStatus: null,
      relationType: null,
      relationName: null,
      secondaryMobile: null,
      guardianName: null,
      address: null,
      nationality: null,
      motherTongue: null,
      occupation: null,
      allergies: null,
      emergency: false,
      medicoLegal: false,
      vip: false,
      permanentAddressSameAsPresent: true,
      allowDuplicate: false,
    });
  });

  it('carries the other basic identity and contact fields of the registration sheet', () => {
    const r = toRegistration(
      {
        ...form,
        title: 'MS',
        middleName: ' Rao ',
        maritalStatus: 'MARRIED',
        relationType: 'D_O',
        relationName: ' Suresh Rao ',
        secondaryMobile: '91234 56780',
      },
      false,
    );
    expect(r).toMatchObject({
      title: 'MS',
      middleName: 'Rao',
      maritalStatus: 'MARRIED',
      relationType: 'D_O',
      relationName: 'Suresh Rao',
      secondaryMobile: '9123456780',
    });
  });

  it('keeps the address together and leaves it out when nothing was entered', () => {
    const r = toRegistration(
      {
        ...form,
        guardianName: ' Anil Rao ',
        addressLine: '12, Lane 4',
        area: 'Kothrud',
        villageTown: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        pincode: ' 411038 ',
      },
      false,
    );
    expect(r.guardianName).toBe('Anil Rao');
    expect(r.address).toEqual({
      line: '12, Lane 4',
      area: 'Kothrud',
      villageTown: 'Pune',
      district: 'Pune',
      state: 'Maharashtra',
      pincode: '411038',
    });
    expect(STATE_OPTIONS[0]).toEqual({ value: '', label: 'Select' });
  });

  it('records whether the permanent address is the same as the present address', () => {
    expect(toRegistration(form, false).permanentAddressSameAsPresent).toBe(true);
    const r = toRegistration({ ...form, permanentAddressSameAsPresent: false }, false);
    expect(r.permanentAddressSameAsPresent).toBe(false);
  });

  it('carries demographics and the allergies that start the clinical allergy list', () => {
    const r = toRegistration(
      {
        ...form,
        nationality: ' Indian ',
        motherTongue: 'Marathi',
        occupation: 'Teacher',
        allergies: ' Penicillin ',
      },
      false,
    );
    expect(r).toMatchObject({
      nationality: 'Indian',
      motherTongue: 'Marathi',
      occupation: 'Teacher',
      allergies: 'Penicillin',
    });
  });

  it('carries the clinical flags exactly as ticked, none by default', () => {
    expect(toRegistration({ ...form, emergency: true }, false)).toMatchObject({
      emergency: true,
      medicoLegal: false,
      vip: false,
    });
    expect(toRegistration({ ...form, medicoLegal: true, vip: true }, false)).toMatchObject({
      emergency: false,
      medicoLegal: true,
      vip: true,
    });
  });

  it('shows the registration fee from settings with no discount and nothing collected here', () => {
    expect(registrationFeeLines(200)).toEqual({
      fee: '₹ 200',
      discount: '₹ 0',
      netPayable: '₹ 200',
    });
    expect(registrationFeeLines(1500).fee).toBe('₹ 1,500');
    expect(registrationFeeLines(null)).toEqual({
      fee: 'Not set',
      discount: '₹ 0',
      netPayable: 'Not set',
    });
  });

  it('counts a medico-legal document only when a file is attached', () => {
    const file = new File(['x'], 'mlc.pdf');
    const row = { documentName: 'MLC', documentType: 'MEDICO_LEGAL', documentNumber: '' };
    expect(medicoLegalEvidence(null, [])).toEqual({
      photoAttached: false,
      medicoLegalDocumentAttached: false,
    });
    expect(medicoLegalEvidence(file, [{ ...row, file: null }])).toEqual({
      photoAttached: true,
      medicoLegalDocumentAttached: false,
    });
    expect(medicoLegalEvidence(file, [{ ...row, file }])).toEqual({
      photoAttached: true,
      medicoLegalDocumentAttached: true,
    });
  });

  it('offers titles, marital status and relation in words, never as codes', () => {
    for (const list of [TITLE_OPTIONS, MARITAL_STATUS_OPTIONS, RELATION_OPTIONS]) {
      for (const o of list) expect(o.label).not.toMatch(/_/);
    }
    expect(RELATION_OPTIONS.map((o) => o.label)).toContain('S/O');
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
      'medico-legal-evidence-required',
      'field-not-kept',
      'date-of-birth-required',
      'no-uhid-series',
      'not-allowed',
      'not-registered',
      'details-refused',
      'already-registered',
    ] as const) {
      const text = registrationMessage(code);
      expect(text).not.toMatch(/^[a-z]+(-[a-z]+)+$/);
      expect(text).toMatch(/^[A-Z]/);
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
