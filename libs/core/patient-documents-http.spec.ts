import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { PatientDocumentError } from './patient-documents';
import { HttpPatientDocuments } from './patient-documents-http';

const ID = '0b6c3f0e-1d2a-4c55-9a51-2f1f0c1d9e01';
const DOC = '5e4d3c2b-1a09-4f8e-9d7c-6b5a4f3e2d10';
const USER = '7a1c2d3e-4f50-4a61-8b72-9c83d4e5f601';

function fake(...replies: (HttpReply | Error)[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply || reply instanceof Error) throw reply ?? new Error('no reply');
    return reply;
  };
  return { calls, api: new HttpPatientDocuments(send, '/api/') };
}

const row = (reprintNo: number, extra: Record<string, unknown> = {}) => ({
  documentId: DOC,
  documentType: 'PATIENT_CARD',
  reprintNo,
  reasonCode: reprintNo ? 'LOST' : null,
  issuedAt: '2026-12-24T05:12:00Z',
  issuedBy: USER,
  ...extra,
});

describe('HttpPatientDocuments', () => {
  it('reads every page of printed documents', async () => {
    const { api, calls } = fake(
      { status: 200, body: { items: [row(1)], nextCursor: 'c2' } },
      { status: 200, body: { items: [row(0)], nextCursor: null } },
    );
    const printed = await api.list(ID);
    expect(printed.map((d) => d.reprintNo)).toEqual([1, 0]);
    expect(printed[0]).toEqual({
      documentId: DOC,
      documentType: 'PATIENT_CARD',
      reprintNo: 1,
      reasonCode: 'LOST',
      issuedAt: '2026-12-24T05:12:00Z',
      issuedBy: USER,
    });
    expect(calls.map((c) => c.url)).toEqual([
      `/api/v1/patients/${ID}/documents`,
      `/api/v1/patients/${ID}/documents?cursor=c2`,
    ]);
  });

  it('drops rows of an unknown document type instead of showing a code', async () => {
    const { api } = fake({
      status: 200,
      body: { items: [row(0, { documentType: 'WRISTBAND' }), row(0)], nextCursor: null },
    });
    expect(await api.list(ID)).toHaveLength(1);
  });

  it('answers not found for a hidden or other-tenant patient', async () => {
    const { api } = fake({ status: 404, body: { code: 'PATIENT_NOT_FOUND' } });
    await expect(api.list(ID)).rejects.toEqual(new PatientDocumentError('not-found'));
  });

  it('issues with an idempotency key and only the contract fields', async () => {
    const { api, calls } = fake({
      status: 201,
      body: { documentId: DOC, downloadUrl: 'https://files.example/x', reprintNo: 2 },
    });
    const issued = await api.issue(ID, {
      documentType: 'PATIENT_CARD',
      reasonCode: 'OTHER',
      reasonText: '  Torn at the fold ',
    });
    expect(issued).toEqual({
      documentId: DOC,
      downloadUrl: 'https://files.example/x',
      reprintNo: 2,
    });
    expect(calls[0]).toMatchObject({
      method: 'POST',
      url: `/api/v1/patients/${ID}/documents`,
      body: { documentType: 'PATIENT_CARD', reasonCode: 'OTHER', reasonText: 'Torn at the fold' },
    });
    expect(calls[0]?.headers?.['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sends no reason fields for a first issue', async () => {
    const { api, calls } = fake({
      status: 201,
      body: { documentId: DOC, downloadUrl: 'https://files.example/x', reprintNo: 0 },
    });
    await api.issue(ID, { documentType: 'PATIENT_REG_SLIP', reasonCode: null });
    expect(calls[0]?.body).toEqual({ documentType: 'PATIENT_REG_SLIP' });
  });

  it('reuses the key when the same request is retried after a lost answer', async () => {
    const { api, calls } = fake(new Error('offline'), {
      status: 201,
      body: { documentId: DOC, downloadUrl: 'https://files.example/x', reprintNo: 1 },
    });
    const request = { documentType: 'PATIENT_CARD', reasonCode: 'LOST' } as const;
    await expect(api.issue(ID, request)).rejects.toEqual(
      new PatientDocumentError('service-unavailable'),
    );
    await api.issue(ID, request);
    expect(calls[1]?.headers?.['Idempotency-Key']).toBe(calls[0]?.headers?.['Idempotency-Key']);
  });

  it.each([
    [403, {}, 'not-allowed'],
    [404, { code: 'PATIENT_NOT_FOUND' }, 'not-found'],
    [422, { code: 'REPRINT_REASON_REQUIRED' }, 'reason-required'],
    [422, { code: 'DOCUMENT_TEMPLATE_MISSING' }, 'template-missing'],
    [422, { code: 'REASON_TEXT_TOO_LONG' }, 'reason-text-too-long'],
    [409, { code: 'DOCUMENT_ALREADY_ISSUED', documentId: DOC, reprintNo: 1 }, 'already-issued'],
    [409, { code: 'PATIENT_NOT_ACTIVE' }, 'patient-not-active'],
    [400, { code: 'PAT-REQUEST-REJECTED' }, 'request-rejected'],
    [503, { code: 'DOCUMENT_SERVICE_UNAVAILABLE' }, 'service-unavailable'],
    [500, {}, 'service-unavailable'],
  ] as const)('maps %s %o to %s', async (status, body, code) => {
    const { api } = fake({ status, body });
    await expect(api.issue(ID, { documentType: 'PATIENT_CARD' })).rejects.toEqual(
      new PatientDocumentError(code),
    );
  });

  it('refuses a link that is not a web address, saying the document was recorded', async () => {
    const { api } = fake({
      status: 201,
      body: { documentId: DOC, downloadUrl: 'javascript:alert(1)', reprintNo: 0 },
    });
    await expect(api.issue(ID, { documentType: 'PATIENT_CARD' })).rejects.toEqual(
      new PatientDocumentError('no-download'),
    );
  });

  it('starts a new key after an answered refusal, so an already issued answer is not repeated', async () => {
    const { api, calls } = fake(
      { status: 409, body: { code: 'DOCUMENT_ALREADY_ISSUED' } },
      {
        status: 201,
        body: { documentId: DOC, downloadUrl: 'https://files.example/x', reprintNo: 1 },
      },
    );
    const request = { documentType: 'PATIENT_CARD', reasonCode: 'LOST' } as const;
    await expect(api.issue(ID, request)).rejects.toEqual(
      new PatientDocumentError('already-issued'),
    );
    await api.issue(ID, request);
    expect(calls[1]?.headers?.['Idempotency-Key']).not.toBe(calls[0]?.headers?.['Idempotency-Key']);
  });
});
