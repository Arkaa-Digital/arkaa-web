import {
  documentLabel,
  lastPrinted,
  nextReprintNo,
  printLabel,
  REASON_LABELS,
  REASON_TEXT_MAX,
  REASON_TEXT_MIN,
  type PatientDocument,
  type PatientDocumentErrorCode,
  type PatientDocumentType,
} from '@arkaa/core';

/** What the reprint dialog (DOC-007 12h) says for one document of one patient. */
export interface ReprintPrompt {
  title: string;
  summary: string;
  note: string;
  action: string;
  reprintNo: number;
}

/** One row of the Printed documents tab (12h); words only, never ids or codes. */
export interface PrintedRow {
  id: string;
  printed: string;
  document: string;
  print: string;
  printedBy: string;
  reason: string;
}

const SHORT: Record<PatientDocumentType, string> = {
  PATIENT_CARD: 'card',
  PATIENT_REG_SLIP: 'slip',
};

const day = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone,
  });

const time = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });

export function reprintPrompt(
  name: string,
  uhid: string,
  printed: readonly PatientDocument[],
  type: PatientDocumentType,
  timeZone?: string,
): ReprintPrompt {
  const short = SHORT[type];
  const last = lastPrinted(printed, type);
  const reprintNo = nextReprintNo(printed, type);
  const when = last ? ` The ${short} was last printed on ${day(last.issuedAt, timeZone)}.` : '';
  return {
    title: `Reprint ${documentLabel(type).toLowerCase()}`,
    summary: `${name}, UHID ${uhid}.${when} This will be reprint ${reprintNo}.`,
    note: `The reprint is free, marked "REPRINT ${reprintNo}" on the ${short} and recorded in the audit log with your name, the time and the reason.`,
    action: `Reprint ${short}`,
    reprintNo,
  };
}

/** Newest first; a printer the screen cannot name shows as a staff member, never as an id. */
export function printedRows(
  printed: readonly PatientDocument[],
  names: ReadonlyMap<string, string>,
  timeZone?: string,
): PrintedRow[] {
  return [...printed]
    .sort((a, b) =>
      a.issuedAt === b.issuedAt
        ? a.documentType === b.documentType
          ? b.reprintNo - a.reprintNo
          : b.documentType.localeCompare(a.documentType)
        : b.issuedAt.localeCompare(a.issuedAt),
    )
    .map((d) => ({
      id: d.documentId,
      printed: `${day(d.issuedAt, timeZone)}, ${time(d.issuedAt, timeZone)}`,
      document: documentLabel(d.documentType),
      print: printLabel(d.reprintNo),
      printedBy: names.get(d.issuedBy) ?? 'Staff member',
      reason: d.reasonCode ? REASON_LABELS[d.reasonCode] : '-',
    }));
}

const ERRORS: Record<PatientDocumentErrorCode, string> = {
  'reason-required': 'Choose a reason for the reprint.',
  'reason-text-required': `Describe the reason in at least ${REASON_TEXT_MIN} characters.`,
  'reason-text-too-long': `Keep the reason to ${REASON_TEXT_MAX} characters or fewer.`,
  'not-allowed': 'You do not have permission to print documents.',
  'not-found': 'This patient is not available for printing.',
  'template-missing':
    'No print layout is set up for this facility. Ask an administrator to add one.',
  'already-issued': 'This document was already printed. The printed documents list is up to date.',
  'patient-not-active': 'This patient record is not active, so nothing can be printed.',
  'request-rejected': 'The print request was not accepted. Nothing was recorded.',
  'no-download':
    'The document was recorded but could not be opened. Reprint it from Printed documents.',
  'service-unavailable':
    'Printing is not available right now. Nothing was recorded; try again later.',
};

export const documentErrorText = (code: PatientDocumentErrorCode): string => ERRORS[code];
