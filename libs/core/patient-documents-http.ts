import type { HttpCall, HttpSend } from './organisation-http';
import {
  PatientDocumentError,
  PatientDocumentsApi,
  type PatientDocument,
  type PatientDocumentIssued,
  type PatientDocumentReason,
  type PatientDocumentRequest,
  type PatientDocumentType,
} from './patient-documents';

/**
 * PAT-102 print and reprint on the patient service (PAT-101). Hidden and other-tenant patients
 * answer not found; a lost answer is retried with the same Idempotency-Key so a document is never
 * issued twice. Only the contract fields are sent, and only a web link is opened.
 */
type Body = Record<string, unknown>;

const MAX_PAGES = 20;
const TYPES: readonly PatientDocumentType[] = ['PATIENT_CARD', 'PATIENT_REG_SLIP'];
const REASONS: readonly PatientDocumentReason[] = ['LOST', 'DAMAGED', 'OTHER'];

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function fromRow(row: Body): PatientDocument | null {
  const type = row['documentType'] as PatientDocumentType;
  if (!TYPES.includes(type)) return null;
  const reason = row['reasonCode'] as PatientDocumentReason;
  return {
    documentId: text(row['documentId']),
    documentType: type,
    reprintNo: typeof row['reprintNo'] === 'number' ? row['reprintNo'] : 0,
    reasonCode: REASONS.includes(reason) ? reason : null,
    issuedAt: text(row['issuedAt']),
    issuedBy: text(row['issuedBy']),
  };
}

function webLink(value: unknown): string | null {
  try {
    const url = new URL(text(value));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export class HttpPatientDocuments extends PatientDocumentsApi {
  /** Key of the last issue request, reused when the same request is sent again. */
  private lastIssue: { request: string; key: string } | null = null;

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(patientId: string): string {
    return `${this.apiBaseUrl}v1/patients/${encodeURIComponent(patientId)}/documents`;
  }

  private async call(call: HttpCall): Promise<Body> {
    let reply;
    try {
      reply = await this.send(call);
    } catch {
      throw new PatientDocumentError('service-unavailable');
    }
    const body = (reply.body ?? {}) as Body;
    if (reply.status >= 200 && reply.status < 300) return body;
    if (reply.status === 403) throw new PatientDocumentError('not-allowed');
    if (reply.status === 404) throw new PatientDocumentError('not-found');
    if (reply.status === 422 && body['code'] === 'REPRINT_REASON_REQUIRED')
      throw new PatientDocumentError('reason-required');
    if (reply.status === 422 && body['code'] === 'DOCUMENT_TEMPLATE_MISSING')
      throw new PatientDocumentError('template-missing');
    if (reply.status === 422 && body['code'] === 'REASON_TEXT_TOO_LONG')
      throw new PatientDocumentError('reason-text-too-long');
    if (reply.status === 409 && body['code'] === 'DOCUMENT_ALREADY_ISSUED')
      throw new PatientDocumentError('already-issued');
    if (reply.status === 409 && body['code'] === 'PATIENT_NOT_ACTIVE')
      throw new PatientDocumentError('patient-not-active');
    if (reply.status === 400) throw new PatientDocumentError('request-rejected');
    throw new PatientDocumentError('service-unavailable');
  }

  async list(patientId: string): Promise<PatientDocument[]> {
    const printed: PatientDocument[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      const body = await this.call({ method: 'GET', url: `${this.url(patientId)}${query}` });
      const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
      for (const item of items) {
        const document = fromRow(item);
        if (document) printed.push(document);
      }
      cursor = typeof body['nextCursor'] === 'string' ? body['nextCursor'] : null;
      if (!cursor) break;
    }
    return printed;
  }

  async issue(patientId: string, request: PatientDocumentRequest): Promise<PatientDocumentIssued> {
    const reasonText = request.reasonText?.trim();
    const sent = {
      documentType: request.documentType,
      ...(request.reasonCode ? { reasonCode: request.reasonCode } : {}),
      ...(request.reasonCode === 'OTHER' && reasonText ? { reasonText } : {}),
    };
    const fingerprint = JSON.stringify([patientId, sent]);
    if (this.lastIssue?.request !== fingerprint) {
      this.lastIssue = { request: fingerprint, key: crypto.randomUUID() };
    }
    let body: Body;
    try {
      body = await this.call({
        method: 'POST',
        url: this.url(patientId),
        headers: { 'Idempotency-Key': this.lastIssue.key },
        body: sent,
      });
    } catch (e) {
      // Only an unanswered or unavailable request keeps its key for a retry; any other answer is final.
      if (!(e instanceof PatientDocumentError && e.code === 'service-unavailable')) {
        this.lastIssue = null;
      }
      throw e;
    }
    // Kept only for retries of an unanswered request; the next issue gets a new key.
    this.lastIssue = null;
    const downloadUrl = webLink(body['downloadUrl']);
    // The document was issued and recorded; only the link to open it is missing.
    if (!downloadUrl) throw new PatientDocumentError('no-download');
    return {
      documentId: text(body['documentId']),
      downloadUrl,
      reprintNo: typeof body['reprintNo'] === 'number' ? body['reprintNo'] : 0,
    };
  }
}
