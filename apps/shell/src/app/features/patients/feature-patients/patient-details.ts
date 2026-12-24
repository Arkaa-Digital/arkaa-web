import type { MenuItem } from '@arkaa/ui';
import type {
  PatientDocument,
  PatientDocumentType,
  PatientGender,
  PatientSummary,
} from '@arkaa/core';
import { ageSexText, bloodGroupText, dateText, maskMobile, patientFlags } from './patients-view';

export interface DetailItem {
  label: string;
  value: string;
}

/** What the Details tab of PAT-S01 shows (DOC-007 12c); no internal codes, mobile masked. */
export interface PatientDetails {
  name: string;
  summary: string;
  identity: DetailItem[];
  clinical: DetailItem[];
}

const GENDER: Record<PatientGender, string> = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOT_RECORDED = 'Not recorded';

/** "14 Mar 1968" from a calendar date, without a time zone shift. */
function calendarDate(iso: string | null): string {
  if (!iso) return NOT_RECORDED;
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

export function patientName(p: PatientSummary): string {
  return [p.firstName, p.lastName].filter(Boolean).join(' ');
}

export function patientDetails(p: PatientSummary, now = new Date()): PatientDetails {
  const flags = patientFlags(p);
  return {
    name: patientName(p),
    summary: `UHID ${p.uhid} · ${ageSexText(p, now)} · Registered ${dateText(p.registeredAt)}`,
    identity: [
      { label: 'Full name', value: patientName(p) },
      { label: 'Gender', value: GENDER[p.gender] },
      { label: 'Date of birth', value: calendarDate(p.dateOfBirth) },
      { label: 'Email', value: p.email ?? NOT_RECORDED },
      { label: 'Primary mobile', value: maskMobile(p.primaryMobile) },
    ],
    clinical: [
      { label: 'Blood group', value: bloodGroupText(p.bloodGroup) },
      { label: 'Allergies', value: p.allergy ? 'Allergy recorded' : 'None recorded' },
      { label: 'Flags', value: flags.length ? flags.join(', ') : 'None' },
    ],
  };
}

/** AC-PAT1-05: printing and reprinting the card and slip need PAT.CARD.PRINT. */
export const canPrintDocuments = (permissions: readonly string[]): boolean =>
  permissions.includes('PAT.CARD.PRINT');

/**
 * The record's print actions, disabled while a print is on its way; once a document was printed
 * its item reads "Reprint card" or "Reprint slip", with the printer icon (12f).
 */
export const printMenu = (
  busy: boolean,
  printed: readonly Pick<PatientDocument, 'documentType'>[] = [],
): MenuItem[] => {
  const done = (type: PatientDocumentType) => printed.some((d) => d.documentType === type);
  return [
    {
      id: 'PATIENT_CARD',
      label: done('PATIENT_CARD') ? 'Reprint card' : 'Print card',
      icon: 'printer',
      disabled: busy,
    },
    {
      id: 'PATIENT_REG_SLIP',
      label: done('PATIENT_REG_SLIP') ? 'Reprint slip' : 'Print slip',
      icon: 'printer',
      disabled: busy,
    },
  ];
};
