/**
 * PAT-102 print and reprint of the registration card and slip (PAT-101 contract
 * `/api/v1/patients/{id}/documents`, designs 12g and 12h). The first issue of a document needs no
 * reason; every later issue is a numbered reprint that needs a reason (AC-PAT1-04), and Other needs
 * 5 to 200 characters of text. The service records every issue in the audit log.
 */
export type PatientDocumentType = 'PATIENT_CARD' | 'PATIENT_REG_SLIP';
export type PatientDocumentReason = 'LOST' | 'DAMAGED' | 'OTHER';

export interface PatientDocument {
  documentId: string;
  documentType: PatientDocumentType;
  /** 0 for the original issue. */
  reprintNo: number;
  reasonCode: PatientDocumentReason | null;
  issuedAt: string;
  issuedBy: string;
}

export interface PatientDocumentRequest {
  documentType: PatientDocumentType;
  reasonCode?: PatientDocumentReason | null;
  reasonText?: string | null;
}

export interface PatientDocumentIssued {
  documentId: string;
  /** Short-lived file link (60 seconds); null on synthetic data, which renders no file. */
  downloadUrl: string | null;
  reprintNo: number;
}

export type PatientDocumentErrorCode =
  | 'reason-required'
  | 'reason-text-required'
  | 'reason-text-too-long'
  | 'not-allowed'
  | 'not-found'
  | 'template-missing'
  | 'already-issued'
  | 'patient-not-active'
  | 'request-rejected'
  | 'no-download'
  | 'service-unavailable';

export class PatientDocumentError extends Error {
  constructor(readonly code: PatientDocumentErrorCode) {
    super(code);
  }
}

export const REASON_TEXT_MIN = 5;
export const REASON_TEXT_MAX = 200;

const LABELS: Record<PatientDocumentType, string> = {
  PATIENT_CARD: 'Registration card',
  PATIENT_REG_SLIP: 'Registration slip',
};

export const REASON_LABELS: Record<PatientDocumentReason, string> = {
  LOST: 'Lost',
  DAMAGED: 'Damaged',
  OTHER: 'Other',
};

export const documentLabel = (type: PatientDocumentType): string => LABELS[type];
export const printLabel = (reprintNo: number): string =>
  reprintNo === 0 ? 'Original' : `Reprint ${reprintNo}`;

/** The latest issue of a document type, or null when it was never printed. */
export function lastPrinted(
  printed: readonly PatientDocument[],
  type: PatientDocumentType,
): PatientDocument | null {
  return printed
    .filter((d) => d.documentType === type)
    .reduce<PatientDocument | null>((a, d) => (!a || d.reprintNo > a.reprintNo ? d : a), null);
}

export function nextReprintNo(printed: readonly PatientDocument[], type: PatientDocumentType) {
  const last = lastPrinted(printed, type);
  return last ? last.reprintNo + 1 : 0;
}

/** Why the request cannot be sent yet, or null when it can. */
export function checkReprint(
  printed: readonly PatientDocument[],
  type: PatientDocumentType,
  reason: PatientDocumentReason | null | undefined,
  text: string | null | undefined,
): PatientDocumentErrorCode | null {
  if (nextReprintNo(printed, type) === 0) return null;
  if (!reason) return 'reason-required';
  if (reason !== 'OTHER') return null;
  const t = (text ?? '').trim();
  if (t.length < REASON_TEXT_MIN) return 'reason-text-required';
  if (t.length > REASON_TEXT_MAX) return 'reason-text-too-long';
  return null;
}

/** Port for print and reprint on the patient service (PAT-101). */
export abstract class PatientDocumentsApi {
  /** Printed documents of a patient of the selected facility, newest first. */
  abstract list(patientId: string): Promise<PatientDocument[]>;
  /** Issues the card or slip; a reprint needs a reason. Nothing is recorded when it fails. */
  abstract issue(
    patientId: string,
    request: PatientDocumentRequest,
  ): Promise<PatientDocumentIssued>;
}

/** Demo adapter: keeps issues in memory for this page only and renders no file. */
export class SyntheticPatientDocuments extends PatientDocumentsApi {
  private readonly printed = new Map<string, PatientDocument[]>();

  constructor(
    private readonly userId: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    super();
  }

  async list(patientId: string): Promise<PatientDocument[]> {
    return [...(this.printed.get(patientId) ?? [])].sort((a, b) =>
      a.issuedAt === b.issuedAt ? b.reprintNo - a.reprintNo : b.issuedAt.localeCompare(a.issuedAt),
    );
  }

  async issue(patientId: string, request: PatientDocumentRequest): Promise<PatientDocumentIssued> {
    const printed = this.printed.get(patientId) ?? [];
    const refusal = checkReprint(
      printed,
      request.documentType,
      request.reasonCode,
      request.reasonText,
    );
    if (refusal) throw new PatientDocumentError(refusal);
    const reprintNo = nextReprintNo(printed, request.documentType);
    const document: PatientDocument = {
      documentId: crypto.randomUUID(),
      documentType: request.documentType,
      reprintNo,
      reasonCode: reprintNo ? (request.reasonCode ?? null) : null,
      issuedAt: this.now().toISOString(),
      issuedBy: this.userId,
    };
    this.printed.set(patientId, [...printed, document]);
    return { documentId: document.documentId, downloadUrl: null, reprintNo };
  }
}
