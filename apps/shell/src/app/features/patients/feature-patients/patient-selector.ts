import type { PatientSummary, RelationType } from '@arkaa/core';
import type { Column } from '@arkaa/ui';
import { ageSexText, dateText, maskMobile } from './patients-view';

/** Search types of the patient selector (DOC-007 12e). */
export const SELECTOR_SEARCH_TYPES = [
  { code: 'ALL', label: 'All fields' },
  { code: 'UHID', label: 'UHID' },
  { code: 'MOBILE', label: 'Mobile' },
  { code: 'NAME', label: 'Name' },
] as const;
export type SelectorSearchType = (typeof SELECTOR_SEARCH_TYPES)[number]['code'];

/** What the selector hands to its host. */
export interface SelectedPatient {
  id: string;
  uhid: string;
  name: string;
}

/** One row of the selector; no internal codes. */
export interface SelectorRow {
  id: string;
  uhid: string;
  name: string;
  relation: string;
  ageSex: string;
  mobile: string;
  lastVisit: string;
  /** ISO time behind "Last visit", for sorting; empty when there was no visit. */
  lastVisitAt: string;
  visits: string;
  visitCount: number;
  dues: string;
  duesRupees: number;
}

const RELATION: Record<RelationType, string> = { S_O: 'S/O', D_O: 'D/O', W_O: 'W/O', C_O: 'C/O' };
const fullName = (p: PatientSummary) => [p.firstName, p.lastName].filter(Boolean).join(' ');

/**
 * Patients for the search: nobody until something is typed; the full UHID or the full mobile
 * number, or a name from two letters. Restricted and inactive records are never listed; most
 * recent visit first.
 */
export function findPatients(
  list: readonly PatientSummary[],
  type: SelectorSearchType,
  text: string,
): PatientSummary[] {
  const term = text.trim().toLowerCase();
  if (!term) return [];
  const digits = term.replace(/[\s-]/g, '');
  const byUhid = (p: PatientSummary) => p.uhid.toLowerCase() === term;
  const byMobile = (p: PatientSummary) => /^\d{10}$/.test(digits) && p.primaryMobile === digits;
  const byName = (p: PatientSummary) =>
    term.length >= 2 && fullName(p).toLowerCase().includes(term);
  const test = {
    ALL: (p: PatientSummary) => byUhid(p) || byMobile(p) || byName(p),
    UHID: byUhid,
    MOBILE: byMobile,
    NAME: byName,
  }[type];
  return list
    .filter((p) => !p.restricted && p.active && test(p))
    .sort((a, b) => (b.lastVisitAt ?? '').localeCompare(a.lastVisitAt ?? ''));
}

export function selectorRow(p: PatientSummary, now = new Date()): SelectorRow {
  return {
    id: p.id,
    uhid: p.uhid,
    name: fullName(p),
    relation:
      p.relationType && p.relationName ? `${RELATION[p.relationType]} ${p.relationName}` : '',
    ageSex: ageSexText(p, now),
    mobile: maskMobile(p.primaryMobile),
    lastVisit: p.lastVisitAt ? dateText(p.lastVisitAt) : 'No visits',
    lastVisitAt: p.lastVisitAt ?? '',
    visits: String(p.visitCount ?? 0),
    visitCount: p.visitCount ?? 0,
    dues: p.duesRupees ? `₹ ${p.duesRupees.toLocaleString('en-IN')}` : 'None',
    duesRupees: p.duesRupees ?? 0,
  };
}

/** Columns of design 12e; dues only for staff who can view bills. */
export function selectorColumns(canViewDues: boolean): Column<SelectorRow>[] {
  const columns: Column<SelectorRow>[] = [
    { key: 'uhid', header: 'UHID' },
    { key: 'name', header: 'Name', sub: 'relation' },
    { key: 'ageSex', header: 'Age / Sex' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'lastVisit', header: 'Last visit', sortKey: 'lastVisitAt' },
    { key: 'visits', header: 'Visits', sortKey: 'visitCount' },
  ];
  return canViewDues
    ? [...columns, { key: 'dues', header: 'Dues', sortKey: 'duesRupees' }]
    : columns;
}

export function matchText(count: number, text: string, facility: string): string {
  const term = text.trim();
  if (!term) return `Type a mobile number, UHID or name to find a patient at ${facility}.`;
  if (count === 0)
    return `No patient matches "${term}" at ${facility}. Check the spelling or the number, or register a new patient.`;
  if (count === 1) return `1 patient matches "${term}" at ${facility}.`;
  return `${count.toLocaleString('en-IN')} patients match "${term}" at ${facility}. Type the full mobile number or UHID to narrow the list.`;
}

export const selectLabel = (row: Pick<SelectorRow, 'name'> | null) =>
  row ? `Select ${row.name}` : 'Select patient';
