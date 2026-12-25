import { describe, expect, it } from 'vitest';
import {
  checkReprint,
  documentLabel,
  lastPrinted,
  nextReprintNo,
  PatientDocumentError,
  printLabel,
  SyntheticPatientDocuments,
  type PatientDocument,
} from './patient-documents';

const ID = '0b6c3f0e-1d2a-4c55-9a51-2f1f0c1d9e01';
const USER = '7a1c2d3e-4f50-4a61-8b72-9c83d4e5f601';
const card = (reprintNo: number, issuedAt: string): PatientDocument => ({
  documentId: crypto.randomUUID(),
  documentType: 'PATIENT_CARD',
  reprintNo,
  reasonCode: reprintNo ? 'LOST' : null,
  issuedAt,
  issuedBy: USER,
});

describe('reprint rule (AC-PAT1-04)', () => {
  it('needs no reason for the first issue', () => {
    expect(checkReprint([], 'PATIENT_CARD', null, '')).toBeNull();
  });

  it('needs a reason once the document was printed', () => {
    const printed = [card(0, '2026-12-19T04:01:00Z')];
    expect(checkReprint(printed, 'PATIENT_CARD', null, '')).toBe('reason-required');
    expect(checkReprint(printed, 'PATIENT_CARD', 'LOST', '')).toBeNull();
    expect(checkReprint(printed, 'PATIENT_REG_SLIP', null, '')).toBeNull();
  });

  it('needs 5 to 200 characters of text for Other', () => {
    const printed = [card(0, '2026-12-19T04:01:00Z')];
    expect(checkReprint(printed, 'PATIENT_CARD', 'OTHER', ' abc ')).toBe('reason-text-required');
    expect(checkReprint(printed, 'PATIENT_CARD', 'OTHER', ' Faded ')).toBeNull();
    expect(checkReprint(printed, 'PATIENT_CARD', 'OTHER', 'x'.repeat(201))).toBe(
      'reason-text-too-long',
    );
  });

  it('numbers the next reprint and finds the last print of a type', () => {
    const printed = [card(1, '2026-12-24T05:12:00Z'), card(0, '2026-12-19T04:01:00Z')];
    expect(nextReprintNo(printed, 'PATIENT_CARD')).toBe(2);
    expect(nextReprintNo(printed, 'PATIENT_REG_SLIP')).toBe(0);
    expect(lastPrinted(printed, 'PATIENT_CARD')?.reprintNo).toBe(1);
    expect(lastPrinted(printed, 'PATIENT_REG_SLIP')).toBeNull();
  });

  it('labels documents and prints in words, never codes', () => {
    expect(documentLabel('PATIENT_CARD')).toBe('Registration card');
    expect(documentLabel('PATIENT_REG_SLIP')).toBe('Registration slip');
    expect(printLabel(0)).toBe('Original');
    expect(printLabel(3)).toBe('Reprint 3');
  });
});

describe('SyntheticPatientDocuments', () => {
  const now = () => new Date('2026-12-24T05:12:00Z');

  it('issues an original, then refuses a reprint without a reason', async () => {
    const api = new SyntheticPatientDocuments(USER, now);
    const first = await api.issue(ID, { documentType: 'PATIENT_CARD' });
    expect(first.reprintNo).toBe(0);
    await expect(api.issue(ID, { documentType: 'PATIENT_CARD' })).rejects.toEqual(
      new PatientDocumentError('reason-required'),
    );
    const again = await api.issue(ID, { documentType: 'PATIENT_CARD', reasonCode: 'DAMAGED' });
    expect(again.reprintNo).toBe(1);
    const listed = await api.list(ID);
    expect(listed.map((d) => d.reprintNo)).toEqual([1, 0]);
    expect(listed[0]).toMatchObject({ reasonCode: 'DAMAGED', issuedBy: USER });
  });

  it('keeps documents per patient', async () => {
    const api = new SyntheticPatientDocuments(USER, now);
    await api.issue(ID, { documentType: 'PATIENT_REG_SLIP' });
    expect(await api.list('other')).toEqual([]);
  });
});
