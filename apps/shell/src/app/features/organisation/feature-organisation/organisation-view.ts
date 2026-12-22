import type { FacilityRecord, FacilityType, NabhStatus } from '@arkaa/core';
import type { StatusTone } from '@arkaa/ui';

/** Readable names for the facility type and NABH codes; codes are never shown to users. */
export const FACILITY_TYPE_LABELS: Record<FacilityType, string> = {
  HOSPITAL: 'Hospital',
  CLINIC: 'Clinic',
  DAY_CARE: 'Day care centre',
  LAB: 'Laboratory',
  PHARMACY: 'Pharmacy',
  DIAGNOSTIC: 'Diagnostic centre',
};

export const NABH_LABELS: Record<NabhStatus, string> = {
  NONE: 'Not accredited',
  ENTRY_LEVEL: 'Entry level',
  ACCREDITED: 'Accredited',
};

/** One row of the facilities table. */
export interface FacilityRow {
  id: string;
  name: string;
  code: string;
  type: string;
  status: string;
  record: FacilityRecord;
}

/** BR-TEN-02 status wording: a future effective date is a scheduled deactivation. */
export function facilityStatus(f: FacilityRecord): string {
  if (!f.active) return 'Inactive';
  return f.inactiveFrom ? `Active until ${f.inactiveFrom}` : 'Active';
}

export function facilityTone(status: string): StatusTone {
  if (status === 'Active') return 'done';
  return status === 'Inactive' ? 'neutral' : 'waiting';
}

export function facilityRow(f: FacilityRecord): FacilityRow {
  return {
    id: f.id,
    name: f.name,
    code: f.code,
    type: FACILITY_TYPE_LABELS[f.type],
    status: facilityStatus(f),
    record: f,
  };
}

/** Rows matching the search text (name or code), in name order. */
export function facilityRows(records: readonly FacilityRecord[], text: string): FacilityRow[] {
  const term = text.trim().toLowerCase();
  return records
    .filter(
      (f) => !term || f.name.toLowerCase().includes(term) || f.code.toLowerCase().includes(term),
    )
    .map(facilityRow)
    .sort((a, b) => a.name.localeCompare(b.name));
}
