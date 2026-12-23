import type { FilterChip } from '@arkaa/ui';

export type PatientGender = 'MALE' | 'FEMALE' | 'OTHER';
export type BloodGroup =
  'A_POS' | 'A_NEG' | 'B_POS' | 'B_NEG' | 'AB_POS' | 'AB_NEG' | 'O_POS' | 'O_NEG';

/** What the patient list needs from the patient master (CORE-019); in-memory until it merges. */
export interface PatientSummary {
  id: string;
  uhid: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  dateOfBirth: string | null;
  ageYears: number | null;
  gender: PatientGender;
  primaryMobile: string;
  bloodGroup: BloodGroup | null;
  registeredAt: string;
  active: boolean;
  /** VIP, medico-legal or restricted: never listed (owner-delegated decision, CORE-019). */
  restricted: boolean;
  allergy: boolean;
  emergency: boolean;
}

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
  flags: string[];
}

const SEX: Record<PatientGender, string> = { MALE: 'M', FEMALE: 'F', OTHER: 'O' };
const DAY = 86_400_000;

/** "98XXXXXX21": mobile numbers are shown masked in lists. */
export function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return 'Not recorded';
  return `${digits.slice(0, 2)}${'X'.repeat(digits.length - 4)}${digits.slice(-2)}`;
}

function ageYears(p: PatientSummary, now: Date): number | null {
  if (!p.dateOfBirth) return p.ageYears;
  const [y, m, d] = p.dateOfBirth.split('-').map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}

/** "61 Y / M". */
export function ageSexText(p: PatientSummary, now = new Date()): string {
  const age = ageYears(p, now);
  return `${age === null ? 'Age not recorded' : `${age} Y`} / ${SEX[p.gender]}`;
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

const dateText = (iso: string) =>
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
    flags: patientFlags(p),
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

/** Search by name, UHID or the full mobile number (the masked form never matches). */
export function matchesPatient(p: PatientSummary, text: string): boolean {
  const term = text.trim().toLowerCase();
  if (!term) return true;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ').toLowerCase();
  return name.includes(term) || p.uhid.includes(term) || p.primaryMobile === term;
}
