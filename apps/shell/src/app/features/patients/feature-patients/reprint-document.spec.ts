import type { PatientDocument } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { documentErrorText, printedRows, reprintPrompt } from './reprint-document';

const USER = '7a1c2d3e-4f50-4a61-8b72-9c83d4e5f601';
const doc = (
  documentType: PatientDocument['documentType'],
  reprintNo: number,
  issuedAt: string,
): PatientDocument => ({
  documentId: `${documentType}-${reprintNo}`,
  documentType,
  reprintNo,
  reasonCode: reprintNo ? 'LOST' : null,
  issuedAt,
  issuedBy: USER,
});

const printed = [
  doc('PATIENT_CARD', 1, '2026-12-24T05:12:00Z'),
  doc('PATIENT_REG_SLIP', 0, '2026-12-19T04:01:00Z'),
  doc('PATIENT_CARD', 0, '2026-12-19T04:01:00Z'),
];

describe('Reprint dialog (DOC-007 12h)', () => {
  it('names the patient, the last print and the reprint number', () => {
    const prompt = reprintPrompt('Imran Shaikh', '100322', printed.slice(1), 'PATIENT_CARD');
    expect(prompt).toEqual({
      title: 'Reprint registration card',
      summary:
        'Imran Shaikh, UHID 100322. The card was last printed on 19 Dec 2026. This will be reprint 1.',
      note: 'The reprint is free, marked "REPRINT 1" on the card and recorded in the audit log with your name, the time and the reason.',
      action: 'Reprint card',
      reprintNo: 1,
    });
  });

  it('counts reprints per document type', () => {
    expect(reprintPrompt('Imran Shaikh', '100322', printed, 'PATIENT_CARD').reprintNo).toBe(2);
    const slip = reprintPrompt('Imran Shaikh', '100322', printed, 'PATIENT_REG_SLIP');
    expect(slip.title).toBe('Reprint registration slip');
    expect(slip.action).toBe('Reprint slip');
    expect(slip.reprintNo).toBe(1);
  });

  it('lists printed documents in words, newest first, with the printer name', () => {
    const names = new Map([[USER, 'Rekha Patil']]);
    expect(printedRows(printed, names, 'Asia/Kolkata')).toEqual([
      {
        id: 'PATIENT_CARD-1',
        printed: '24 Dec 2026, 10:42',
        document: 'Registration card',
        print: 'Reprint 1',
        printedBy: 'Rekha Patil',
        reason: 'Lost',
      },
      {
        id: 'PATIENT_REG_SLIP-0',
        printed: '19 Dec 2026, 09:31',
        document: 'Registration slip',
        print: 'Original',
        printedBy: 'Rekha Patil',
        reason: '-',
      },
      {
        id: 'PATIENT_CARD-0',
        printed: '19 Dec 2026, 09:31',
        document: 'Registration card',
        print: 'Original',
        printedBy: 'Rekha Patil',
        reason: '-',
      },
    ]);
  });

  it('never shows an internal user id for an unknown printer', () => {
    expect(printedRows(printed.slice(0, 1), new Map(), 'Asia/Kolkata')[0]?.printedBy).toBe(
      'Staff member',
    );
  });

  it('explains every refusal in words', () => {
    expect(documentErrorText('reason-required')).toBe('Choose a reason for the reprint.');
    expect(documentErrorText('reason-text-required')).toBe(
      'Describe the reason in at least 5 characters.',
    );
    expect(documentErrorText('reason-text-too-long')).toBe(
      'Keep the reason to 200 characters or fewer.',
    );
    expect(documentErrorText('not-allowed')).toBe('You do not have permission to print documents.');
    expect(documentErrorText('not-found')).toBe('This patient is not available for printing.');
    expect(documentErrorText('template-missing')).toBe(
      'No print layout is set up for this facility. Ask an administrator to add one.',
    );
    expect(documentErrorText('service-unavailable')).toBe(
      'Printing is not available right now. Nothing was recorded; try again later.',
    );
  });
});
