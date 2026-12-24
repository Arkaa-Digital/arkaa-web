import { describe, expect, it } from 'vitest';
import type { PatientSummary } from '@arkaa/core';
import {
  SELECTOR_SEARCH_TYPES,
  findPatients,
  matchText,
  selectLabel,
  selectorColumns,
  selectorRow,
} from './patient-selector';

const now = new Date(2026, 11, 23, 10, 0);
const patient = (over: Partial<PatientSummary> = {}): PatientSummary => ({
  id: 'p-100322',
  uhid: '100322',
  firstName: 'Imran',
  lastName: 'Shaikh',
  email: null,
  dateOfBirth: null,
  ageYears: 58,
  gender: 'MALE',
  primaryMobile: '9900000043',
  bloodGroup: null,
  registeredAt: '2026-12-01T10:00:00.000Z',
  active: true,
  restricted: false,
  allergy: false,
  emergency: false,
  ...over,
});

const list = [
  patient(),
  patient({ id: 'p-100198', uhid: '100198', ageYears: 24, lastVisitAt: '2026-11-02T10:00:00Z' }),
  patient({
    id: 'p-100087',
    uhid: '100087',
    firstName: 'Iqra',
    gender: 'FEMALE',
    lastVisitAt: '2026-12-19T10:00:00Z',
  }),
  patient({ id: 'p-r', uhid: '100200', firstName: 'Hidden', restricted: true }),
];

describe('patient selector (PAT-S09, design 12e)', () => {
  it('searches by all fields, UHID, mobile or name', () => {
    expect(SELECTOR_SEARCH_TYPES.map((t) => t.label)).toEqual([
      'All fields',
      'UHID',
      'Mobile',
      'Name',
    ]);
  });

  it('lists nobody until something is typed', () => {
    expect(findPatients(list, 'ALL', '  ')).toEqual([]);
  });

  it('matches the full UHID or the full mobile number only', () => {
    expect(findPatients(list, 'UHID', '100198').map((p) => p.uhid)).toEqual(['100198']);
    expect(findPatients(list, 'UHID', '1001')).toEqual([]);
    expect(findPatients(list, 'MOBILE', '99000 00043')).toHaveLength(3);
    expect(findPatients(list, 'MOBILE', '990000004')).toEqual([]);
    expect(findPatients(list, 'MOBILE', '100198')).toEqual([]);
  });

  it('matches names from two letters, most recent visit first', () => {
    expect(findPatients(list, 'NAME', 's')).toEqual([]);
    expect(findPatients(list, 'ALL', 'shaikh').map((p) => p.uhid)).toEqual([
      '100087',
      '100198',
      '100322',
    ]);
    expect(findPatients(list, 'NAME', '100322')).toEqual([]);
  });

  it('never lists inactive patients, so a deactivated record cannot be picked', () => {
    const inactive = patient({ id: 'p-100245', uhid: '100245', firstName: 'Ravi', active: false });
    expect(findPatients([inactive], 'UHID', '100245')).toEqual([]);
    expect(findPatients([inactive], 'NAME', 'ravi')).toEqual([]);
  });

  it('never lists restricted records, even by the full UHID', () => {
    expect(findPatients(list, 'UHID', '100200')).toEqual([]);
    expect(findPatients(list, 'ALL', 'hidden')).toEqual([]);
  });

  it('shows one row per patient in words, with the mobile number masked', () => {
    const imran = patient({
      relationType: 'S_O',
      relationName: 'Yusuf Shaikh',
      lastVisitAt: '2026-12-19T10:00:00Z',
      visitCount: 3,
      duesRupees: 450,
    });
    expect(selectorRow(imran, now)).toEqual({
      id: 'p-100322',
      uhid: '100322',
      name: 'Imran Shaikh',
      relation: 'S/O Yusuf Shaikh',
      ageSex: '58 Y / M',
      mobile: '99XXXXXX43',
      lastVisit: '19 Dec 2026',
      lastVisitAt: '2026-12-19T10:00:00Z',
      visits: '3',
      visitCount: 3,
      dues: '₹ 450',
      duesRupees: 450,
    });
    expect(selectorRow(patient(), now)).toMatchObject({
      relation: '',
      lastVisit: 'No visits',
      visits: '0',
      dues: 'None',
    });
  });

  it('sorts last visit, visits and dues by their values, not their text', () => {
    const sortKeys = Object.fromEntries(selectorColumns(true).map((c) => [c.key, c.sortKey]));
    expect(sortKeys).toMatchObject({
      lastVisit: 'lastVisitAt',
      visits: 'visitCount',
      dues: 'duesRupees',
    });
  });

  it('shows dues only to staff who can view bills', () => {
    expect(selectorColumns(true).map((c) => c.header)).toEqual([
      'UHID',
      'Name',
      'Age / Sex',
      'Mobile',
      'Last visit',
      'Visits',
      'Dues',
    ]);
    expect(selectorColumns(false).map((c) => c.header)).not.toContain('Dues');
  });

  it('says how many patients match and how to narrow the list', () => {
    expect(matchText(3, 'Shaikh', 'City Care Hospital, Pune')).toBe(
      '3 patients match "Shaikh" at City Care Hospital, Pune. Type the full mobile number or UHID to narrow the list.',
    );
    expect(matchText(1, '100322', 'Main Hospital')).toBe(
      '1 patient matches "100322" at Main Hospital.',
    );
    expect(matchText(0, 'Zed', 'Main Hospital')).toBe(
      'No patient matches "Zed" at Main Hospital. Check the spelling or the number, or register a new patient.',
    );
    expect(matchText(0, ' ', 'Main Hospital')).toBe(
      'Type a mobile number, UHID or name to find a patient at Main Hospital.',
    );
  });

  it('names the chosen patient on the select button', () => {
    expect(selectLabel(null)).toBe('Select patient');
    expect(selectLabel({ name: 'Imran Shaikh' })).toBe('Select Imran Shaikh');
  });
});
