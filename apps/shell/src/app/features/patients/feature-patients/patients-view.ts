import type { BloodGroup, PatientGender, PatientSearch, PatientSummary } from '@arkaa/core';
import type { FilterChip, StatusTone } from '@arkaa/ui';

export type { PatientSummary };

/** One row of the Patients table (DOC-007 12); no internal codes. */
export interface PatientRow {
  id: string;
  uhid: string;
  name: string;
  email: string;
  ageSex: string;
  mobile: string;
  bloodGroup: string;
  registered: string;
  status: string;
  flags: string;
}

const SEX: Record<PatientGender, string> = { MALE: 'M', FEMALE: 'F', OTHER: 'O' };
const DAY = 86_400_000;

/** "98XXXXXX21": mobile numbers are shown masked in lists. */
export function maskMobile(mobile: string): string {
  // The patient service sends numbers already masked in this form.
  if (/^\d{2}X+\d{2}$/.test(mobile)) return mobile;
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return 'Not recorded';
  return `${digits.slice(0, 2)}${'X'.repeat(digits.length - 4)}${digits.slice(-2)}`;
}

function ageYears(p: PatientSummary, now: Date): number | null {
  if (!p.dateOfBirth) return p.ageYears;
  const [y = 0, m = 1, d = 1] = p.dateOfBirth.split('-').map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}

/** "61 Y", or "34 Y (est.)" when given as an age without a date of birth (AC-PAT1-08). */
export function ageText(p: PatientSummary, now = new Date(), markEstimated = false): string {
  const age = ageYears(p, now);
  if (age === null) return 'Age not recorded';
  return markEstimated && !p.dateOfBirth ? `${age} Y (est.)` : `${age} Y`;
}

/** "M", "F" or "O". */
export function sexText(p: PatientSummary): string {
  return SEX[p.gender];
}

/** "61 Y / M". */
export function ageSexText(p: PatientSummary, now = new Date()): string {
  return `${ageText(p, now)} / ${sexText(p)}`;
}

/** "B positive", "AB negative" or "Not recorded". */
export function bloodGroupText(group: BloodGroup | null): string {
  if (!group) return 'Not recorded';
  const [abo, rh] = group.split('_');
  return `${abo} ${rh === 'POS' ? 'positive' : 'negative'}`;
}

export function patientFlags(p: PatientSummary): string[] {
  return [p.allergy ? 'Allergy' : null, p.emergency ? 'Emergency' : null].filter(
    (f): f is string => f !== null,
  );
}

/** Status chip tones: active is done, inactive neutral (DOC-007 12). */
export function patientTone(text: string): StatusTone {
  if (text === 'Active') return 'done';
  return 'neutral';
}

/** Flag chips (allergy, emergency) are informational, as drawn in DOC-007 12. */
export function flagTone(): StatusTone {
  return 'doctor';
}

export const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export function patientRow(p: PatientSummary, now = new Date()): PatientRow {
  return {
    id: p.id,
    uhid: p.uhid,
    name: [p.firstName, p.lastName].filter(Boolean).join(' '),
    email: p.email ?? 'No email',
    ageSex: ageSexText(p, now),
    mobile: maskMobile(p.primaryMobile),
    bloodGroup: bloodGroupText(p.bloodGroup),
    registered: dateText(p.registeredAt),
    status: p.active ? 'Active' : 'Inactive',
    flags: patientFlags(p).join(', '),
  };
}

/** Restricted records are never listed; they are found by UHID with the restricted-records permission. */
export function listablePatients(list: readonly PatientSummary[]): PatientSummary[] {
  return list.filter((p) => !p.restricted);
}

const recent = (p: PatientSummary, now: Date) =>
  now.getTime() - new Date(p.registeredAt).getTime() <= 7 * DAY;

/** Quick filters per DOC-007 12, counted over listable records. */
export function patientChips(list: readonly PatientSummary[], now = new Date()): FilterChip[] {
  return [
    { id: 'ALL', label: 'All', count: list.length },
    { id: 'ACTIVE', label: 'Active', count: list.filter((p) => p.active).length },
    { id: 'INACTIVE', label: 'Inactive', count: list.filter((p) => !p.active).length },
    {
      id: 'RECENT',
      label: 'Registered: last 7 days',
      count: list.filter((p) => recent(p, now)).length,
    },
  ];
}

export function applyPatientChip(
  list: readonly PatientSummary[],
  chip: string,
  now = new Date(),
): PatientSummary[] {
  if (chip === 'ACTIVE') return list.filter((p) => p.active);
  if (chip === 'INACTIVE') return list.filter((p) => !p.active);
  if (chip === 'RECENT') return list.filter((p) => recent(p, now));
  return [...list];
}

/** The service search for a chip and the typed text (WEB-030): the chip becomes status or dates. */
export function patientSearch(
  chip: string,
  text: string,
  now = new Date(),
  searchType = 'ALL',
): PatientSearch {
  const type = searchType === 'ABHA_NUMBER' ? 'ABHA_NUMBER' : 'ALL';
  const query: PatientSearch = { searchType: type, text: text.trim() };
  if (chip === 'ACTIVE' || chip === 'INACTIVE') query.status = chip;
  if (chip === 'RECENT') query.from = new Date(now.getTime() - 7 * DAY).toISOString();
  return query;
}

/** Search by name, UHID or the full mobile number (the masked form never matches). */
export function matchesPatient(p: PatientSummary, text: string): boolean {
  const term = text.trim().toLowerCase();
  if (!term) return true;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ').toLowerCase();
  return name.includes(term) || p.uhid.includes(term) || p.primaryMobile === term;
}
