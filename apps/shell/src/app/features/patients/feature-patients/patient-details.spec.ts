import type { PatientSummary } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { canPrintDocuments, patientDetails, printMenu } from './patient-details';

const now = new Date(2026, 11, 23, 10, 0);

const imran: PatientSummary = {
  id: 'p-100322',
  uhid: '100322',
  firstName: 'Imran',
  lastName: 'Shaikh',
  email: 'imran.s@mail.example',
  dateOfBirth: '1968-03-14',
  ageYears: null,
  gender: 'MALE',
  primaryMobile: '9900000043',
  bloodGroup: 'A_NEG',
  registeredAt: new Date(2026, 11, 19, 9, 0).toISOString(),
  active: true,
  restricted: false,
  allergy: false,
  emergency: false,
};

describe('Patient details (DOC-007 12c)', () => {
  it('heads the page with name, UHID, age and sex and the registration date', () => {
    const d = patientDetails(imran, now);
    expect(d.name).toBe('Imran Shaikh');
    expect(d.summary).toBe('UHID 100322 · 58 Y / M · Registered 19 Dec 2026');
  });

  it('shows identity and contact in words with the mobile number masked', () => {
    expect(patientDetails(imran, now).identity).toEqual([
      { label: 'Full name', value: 'Imran Shaikh' },
      { label: 'Gender', value: 'Male' },
      { label: 'Date of birth', value: '14 Mar 1968' },
      { label: 'Email', value: 'imran.s@mail.example' },
      { label: 'Primary mobile', value: '99XXXXXX43' },
    ]);
  });

  it('shows clinical flags, saying when nothing is recorded', () => {
    expect(patientDetails(imran, now).clinical).toEqual([
      { label: 'Blood group', value: 'A negative' },
      { label: 'Allergies', value: 'None recorded' },
      { label: 'Flags', value: 'None' },
    ]);
    const flagged = patientDetails(
      {
        ...imran,
        allergy: true,
        emergency: true,
        bloodGroup: null,
        email: null,
        dateOfBirth: null,
        ageYears: 40,
      },
      now,
    );
    expect(flagged.clinical.map((f) => f.value)).toEqual([
      'Not recorded',
      'Allergy recorded',
      'Allergy, Emergency',
    ]);
    expect(flagged.identity).toContainEqual({ label: 'Date of birth', value: 'Not recorded' });
    expect(flagged.identity).toContainEqual({ label: 'Email', value: 'Not recorded' });
  });
});

describe('Patient record print actions (AC-PAT1-05)', () => {
  it('are offered only with PAT.CARD.PRINT', () => {
    expect(canPrintDocuments(['PAT.PATIENT.READ', 'PAT.CARD.PRINT'])).toBe(true);
    expect(canPrintDocuments(['PAT.PATIENT.READ', 'PAT.PATIENT.IMPORT'])).toBe(false);
    expect(canPrintDocuments([])).toBe(false);
  });

  it('are disabled while a print is on its way', () => {
    expect(printMenu(false).map((i) => i.disabled)).toEqual([false, false]);
    expect(printMenu(true).map((i) => i.disabled)).toEqual([true, true]);
  });

  it('offers a reprint once a document was printed, with the printer icon (12f)', () => {
    expect(printMenu(false).map((i) => i.label)).toEqual(['Print card', 'Print slip']);
    const menu = printMenu(false, [{ documentType: 'PATIENT_CARD' }]);
    expect(menu.map((i) => i.label)).toEqual(['Reprint card', 'Print slip']);
    expect(menu.every((i) => i.icon === 'printer')).toBe(true);
  });
});
