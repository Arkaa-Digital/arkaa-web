import type { PatientSummary } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { patientBanner } from './patient-banner';

const now = new Date(2026, 11, 24, 10, 0);

const sunita: PatientSummary = {
  id: 'p-100340',
  uhid: '100340',
  firstName: 'Sunita',
  lastName: 'Pawar',
  email: null,
  dateOfBirth: null,
  ageYears: 34,
  gender: 'FEMALE',
  primaryMobile: '9700000008',
  bloodGroup: null,
  registeredAt: new Date(2026, 11, 19, 9, 0).toISOString(),
  active: true,
  restricted: false,
  allergy: true,
  emergency: false,
};

describe('Patient banner (PAT-S02, DOC-007 12f)', () => {
  it('shows name, UHID, age and sex, the masked mobile and the blood group', () => {
    const b = patientBanner(sunita, {}, now);
    expect(b.name).toBe('Sunita Pawar');
    expect(b.uhid).toBe('100340');
    expect(b.items).toEqual([
      { label: 'Age / Sex', value: '34 Y (est.) / F' },
      { label: 'Mobile', value: '97XXXXXX08' },
      { label: 'Blood group', value: 'Not recorded' },
    ]);
    expect(JSON.stringify(b)).not.toContain('9700000008');
  });

  it('shows the age without the estimate mark when a date of birth is recorded', () => {
    const withDob = { ...sunita, dateOfBirth: '1992-03-14', ageYears: null };
    expect(patientBanner(withDob, {}, now).items[0]).toEqual({
      label: 'Age / Sex',
      value: '34 Y / F',
    });
  });

  it('adds the encounter number and payer when the screen has them', () => {
    const b = patientBanner(sunita, { encounter: 'OP-2026-004512', payer: 'Self pay' }, now);
    expect(b.items.slice(3)).toEqual([
      { label: 'Encounter', value: 'OP-2026-004512' },
      { label: 'Payer', value: 'Self pay' },
    ]);
  });

  it('shows only the allergy and emergency flags, as alert and waiting chips', () => {
    expect(patientBanner(sunita, {}, now).flags).toEqual([
      { label: 'Allergy recorded', tone: 'danger' },
    ]);
    const both = patientBanner({ ...sunita, emergency: true }, {}, now);
    expect(both.flags.map((f) => f.label)).toEqual(['Allergy recorded', 'Emergency']);
    expect(patientBanner({ ...sunita, allergy: false }, {}, now).flags).toEqual([]);
  });
});
