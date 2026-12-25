import { describe, expect, it } from 'vitest';
import {
  type PatientSummary,
  ageSexText,
  applyPatientChip,
  bloodGroupText,
  listablePatients,
  maskMobile,
  matchesPatient,
  patientChips,
  patientFlags,
  patientRow,
  patientSearch,
  patientTone,
  flagTone,
} from './patients-view';

const now = new Date(2026, 11, 23, 10, 0);

function patient(over: Partial<PatientSummary>): PatientSummary {
  return {
    id: 'p-1',
    uhid: '100356',
    firstName: 'Arjun',
    lastName: 'Desai',
    email: 'arjun.d@mail.example',
    dateOfBirth: '1965-03-02',
    ageYears: null,
    gender: 'MALE',
    primaryMobile: '9812345621',
    bloodGroup: 'B_POS',
    registeredAt: new Date(2026, 11, 22, 9, 0).toISOString(),
    active: true,
    restricted: false,
    allergy: false,
    emergency: false,
    ...over,
  };
}

describe('patient list wording (DOC-007 12)', () => {
  it('masks the mobile number, keeping the first two and last two digits', () => {
    expect(maskMobile('9812345621')).toBe('98XXXXXX21');
    expect(maskMobile('')).toBe('Not recorded');
    expect(maskMobile('98XXXXXX21')).toBe('98XXXXXX21');
  });

  it('shows age and sex as "61 Y / M"', () => {
    expect(ageSexText(patient({}), now)).toBe('61 Y / M');
    expect(ageSexText(patient({ dateOfBirth: null, ageYears: 29, gender: 'FEMALE' }), now)).toBe(
      '29 Y / F',
    );
    expect(ageSexText(patient({ dateOfBirth: null, ageYears: null, gender: 'OTHER' }), now)).toBe(
      'Age not recorded / O',
    );
  });

  it('writes blood groups in words, never as codes', () => {
    expect(bloodGroupText('B_POS')).toBe('B positive');
    expect(bloodGroupText('AB_NEG')).toBe('AB negative');
    expect(bloodGroupText(null)).toBe('Not recorded');
  });

  it('builds a row without internal ids or codes', () => {
    const row = patientRow(patient({}), now);
    expect(row).toEqual({
      id: 'p-1',
      uhid: '100356',
      name: 'Arjun Desai',
      email: 'arjun.d@mail.example',
      ageSex: '61 Y / M',
      mobile: '98XXXXXX21',
      bloodGroup: 'B positive',
      registered: '22 Dec 2026',
      status: 'Active',
      flags: '',
    });
    expect(patientRow(patient({ email: null, active: false }), now)).toMatchObject({
      email: 'No email',
      status: 'Inactive',
    });
  });

  it('lists allergy and emergency flags in words', () => {
    expect(patientFlags(patient({ allergy: true, emergency: true }))).toEqual([
      'Allergy',
      'Emergency',
    ]);
  });
});

describe('patient tones', () => {
  it('marks active as done, inactive as neutral and flags as alerts', () => {
    expect(patientTone('Active')).toBe('done');
    expect(patientTone('Inactive')).toBe('neutral');
    expect(flagTone()).toBe('doctor');
  });
});

describe('patient list filters', () => {
  const list = [
    patient({ id: 'a' }),
    patient({ id: 'b', active: false }),
    patient({ id: 'c', registeredAt: new Date(2026, 10, 1).toISOString() }),
    patient({ id: 'r', restricted: true }),
  ];

  it('never lists restricted records', () => {
    expect(listablePatients(list).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('counts the chips over listable records only', () => {
    expect(patientChips(listablePatients(list), now)).toEqual([
      { id: 'ALL', label: 'All', count: 3 },
      { id: 'ACTIVE', label: 'Active', count: 2 },
      { id: 'INACTIVE', label: 'Inactive', count: 1 },
      { id: 'RECENT', label: 'Registered: last 7 days', count: 2 },
    ]);
  });

  it('applies a chip', () => {
    const shown = listablePatients(list);
    expect(applyPatientChip(shown, 'ACTIVE', now).map((p) => p.id)).toEqual(['a', 'c']);
    expect(applyPatientChip(shown, 'INACTIVE', now).map((p) => p.id)).toEqual(['b']);
    expect(applyPatientChip(shown, 'RECENT', now).map((p) => p.id)).toEqual(['a', 'b']);
    expect(applyPatientChip(shown, 'ALL', now)).toHaveLength(3);
  });

  it('searches by name, UHID or full mobile number', () => {
    const p = patient({});
    expect(matchesPatient(p, 'desai')).toBe(true);
    expect(matchesPatient(p, '100356')).toBe(true);
    expect(matchesPatient(p, '9812345621')).toBe(true);
    expect(matchesPatient(p, '98XX')).toBe(false);
    expect(matchesPatient(p, '  ')).toBe(true);
    expect(matchesPatient(p, 'shaikh')).toBe(false);
  });
});

describe('patientSearch (WEB-030)', () => {
  const now = new Date('2026-12-24T10:00:00Z');
  it('sends the typed text and turns the chip into status or dates', () => {
    expect(patientSearch('ALL', ' asha ', now)).toEqual({ searchType: 'ALL', text: 'asha' });
    expect(patientSearch('ACTIVE', '', now)).toMatchObject({ status: 'ACTIVE' });
    expect(patientSearch('INACTIVE', '', now)).toMatchObject({ status: 'INACTIVE' });
    expect(patientSearch('RECENT', '', now)).toMatchObject({ from: '2026-12-17T10:00:00.000Z' });
  });

  it('searches by ABHA number when that type is chosen, otherwise all fields (PAT-102)', () => {
    expect(patientSearch('ALL', '91-1234-5678-9012', now, 'ABHA_NUMBER')).toEqual({
      searchType: 'ABHA_NUMBER',
      text: '91-1234-5678-9012',
    });
    expect(patientSearch('ALL', 'asha', now, 'UNKNOWN')).toMatchObject({ searchType: 'ALL' });
  });
});
