import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { PatientDirectoryError, type PatientRegistration } from './patient-directory';
import { HttpPatientDirectory, localDate } from './patient-directory-http';
import { PatientImportFileError } from './patient-import';

const BASE = '/api/';
const ID = '0b6c3f0e-1d2a-4c55-9a51-2f1f0c1d9e01';
const ROW = {
  id: ID,
  uhid: 'OPD00000007',
  mobile: '98XXXXXX10',
  name: 'Asha Rao',
  age: 36,
  gender: 'FEMALE',
  bloodGroup: 'B_POS',
  status: 'ACTIVE',
  registered: '2026-12-24T03:00:00Z',
  emergency: false,
};
const DETAILS = {
  id: ID,
  uhid: 'OPD00000007',
  name: 'Asha Rao',
  gender: 'FEMALE',
  dateOfBirth: '1990-05-01',
  ageYears: null,
  mobile: '98XXXXXX10',
  status: 'ACTIVE',
  registeredAt: '2026-12-24T03:00:00Z',
  emergency: true,
};
const INPUT: PatientRegistration = {
  firstName: ' Asha ',
  lastName: 'Rao',
  gender: 'FEMALE',
  dateOfBirth: '1990-05-01',
  ageYears: null,
  primaryMobile: '9876543210',
  email: null,
  bloodGroup: null,
  permanentAddressSameAsPresent: true,
  emergency: false,
  medicoLegal: false,
  vip: false,
  allowDuplicate: false,
};

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpPatientDirectory(send, BASE) };
}

describe('HttpPatientDirectory', () => {
  it('lists visible patients of the facility and follows the next page', async () => {
    const { api, calls } = fake([
      { status: 200, body: { items: [ROW], nextCursor: 'next' } },
      { status: 200, body: { items: [{ ...ROW, id: 'b', status: 'INACTIVE', name: 'Ravi' }] } },
    ]);

    const list = await api.list();

    expect(list.map((p) => [p.uhid, p.firstName, p.lastName, p.active])).toEqual([
      ['OPD00000007', 'Asha', 'Rao', true],
      ['OPD00000007', 'Ravi', null, false],
    ]);
    expect(list[0]).toMatchObject({ primaryMobile: '98XXXXXX10', ageYears: 36, restricted: false });
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/v1/patients/search' });
    expect(calls[0].body).toMatchObject({ searchType: 'ALL', limit: 100, cursor: null });
    expect(calls[1].body).toMatchObject({ cursor: 'next' });
    expect(calls[0].headers?.['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reads one patient and answers null when the service does not show it', async () => {
    const { api, calls } = fake([
      { status: 200, body: DETAILS },
      { status: 404, body: { code: 'PATIENT_NOT_FOUND' } },
    ]);

    const found = await api.get(ID);

    expect(found).toMatchObject({
      uhid: 'OPD00000007',
      firstName: 'Asha',
      lastName: 'Rao',
      dateOfBirth: '1990-05-01',
      emergency: true,
    });
    expect(calls[0]).toMatchObject({ method: 'GET', url: `/api/v1/patients/${ID}` });
    expect(await api.get('a/b')).toBeNull();
    expect(calls[1].url).toBe('/api/v1/patients/a%2Fb');
  });

  it('registers with the fields the service keeps and returns the new patient', async () => {
    const { api, calls } = fake([
      { status: 201, body: { id: ID, uhid: 'OPD00000007', mobile: '98XXXXXX10' } },
    ]);

    const created = await api.register(INPUT);

    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/v1/patients' });
    expect(calls[0].body).toEqual({
      firstName: 'Asha',
      lastName: 'Rao',
      gender: 'FEMALE',
      mobile: '9876543210',
      dateOfBirth: '1990-05-01',
    });
    expect(created).toMatchObject({ id: ID, uhid: 'OPD00000007', firstName: 'Asha' });
    expect(created.primaryMobile).toBe('98XXXXXX10');
  });

  it('refuses data the service does not keep yet instead of dropping it', async () => {
    const { api, calls } = fake([]);
    for (const extra of [
      { allergies: 'Penicillin' },
      { emergency: true },
      { vip: true },
      { medicoLegal: true },
      { email: 'asha@mail.example' },
      { bloodGroup: 'B_POS' as const },
      { relationName: 'Rao' },
      { address: { line1: '1 Road' } as never },
      { permanentAddressSameAsPresent: false },
    ]) {
      await expect(api.register({ ...INPUT, ...extra })).rejects.toEqual(
        new PatientDirectoryError('field-not-kept'),
      );
    }
    await expect(api.register({ ...INPUT, dateOfBirth: null, ageYears: 30 })).rejects.toEqual(
      new PatientDirectoryError('date-of-birth-required'),
    );
    expect(calls).toEqual([]);
  });

  it('turns every service refusal of a registration into words on screen', async () => {
    const { api } = fake([
      { status: 422, body: { code: 'UHID_SERIES_MISSING' } },
      { status: 403, body: {} },
      { status: 409, body: { code: 'PATIENT_DUPLICATE' } },
      { status: 409, body: { code: 'PAT-REQUEST-REJECTED' } },
      { status: 400, body: { code: 'PAT-REQUEST-REJECTED' } },
      { status: 500, body: {} },
    ]);
    for (const code of [
      'no-uhid-series',
      'not-allowed',
      'already-registered',
      'not-registered',
      'details-refused',
      'not-registered',
    ] as const) {
      await expect(api.register(INPUT)).rejects.toEqual(new PatientDirectoryError(code));
    }
    const lost = new HttpPatientDirectory(async () => {
      throw new Error('offline');
    }, BASE);
    await expect(lost.register(INPUT)).rejects.toEqual(new PatientDirectoryError('not-registered'));
    await expect(lost.list()).rejects.toThrow('unreachable');
  });

  it('checks the input before sending and reuses the request key for a retry', async () => {
    const { api, calls } = fake([
      { status: 500, body: {} },
      { status: 201, body: { id: ID, uhid: 'OPD00000007', mobile: '98XXXXXX10' } },
      { status: 201, body: { id: 'c', uhid: 'OPD00000008', mobile: '98XXXXXX10' } },
    ]);
    for (const [change, code] of [
      [{ firstName: '  ' }, 'first-name-required'],
      [{ primaryMobile: '1234567890' }, 'mobile-invalid'],
      [{ dateOfBirth: '2999-01-01' }, 'date-of-birth-future'],
    ] as const) {
      await expect(api.register({ ...INPUT, ...change })).rejects.toEqual(
        new PatientDirectoryError(code),
      );
    }
    expect(calls).toEqual([]);

    await expect(api.register(INPUT)).rejects.toEqual(new PatientDirectoryError('not-registered'));
    await api.register(INPUT);
    await api.register({ ...INPUT, lastName: 'Rai' });

    expect(calls[1].headers?.['Idempotency-Key']).toBe(calls[0].headers?.['Idempotency-Key']);
    expect(calls[2].headers?.['Idempotency-Key']).not.toBe(calls[0].headers?.['Idempotency-Key']);
  });

  it('uses a new key after a registration succeeded and compares local dates', async () => {
    const { api, calls } = fake([
      { status: 201, body: { id: ID, uhid: 'OPD00000007', mobile: '98XXXXXX10' } },
      { status: 201, body: { id: 'c', uhid: 'OPD00000008', mobile: '98XXXXXX10' } },
    ]);
    await api.register(INPUT);
    await api.register(INPUT);
    expect(calls[1].headers?.['Idempotency-Key']).not.toBe(calls[0].headers?.['Idempotency-Key']);
    expect(localDate(new Date(2026, 11, 25, 0, 30))).toBe('2026-12-25');
    // Today's local date is not in the future, so it is sent to the service.
    await api.register({ ...INPUT, dateOfBirth: localDate(new Date()) }).catch(() => undefined);
    expect(calls).toHaveLength(3);
  });

  it('keeps import and the fee off until the service offers them', async () => {
    const { api } = fake([]);
    expect(await api.registrationFee()).toBeNull();
    await expect(api.previewImport('a', 'b.csv')).rejects.toBeInstanceOf(PatientImportFileError);
    await expect(api.importPatients({} as never)).rejects.toBeInstanceOf(PatientImportFileError);
  });

  describe('search (WEB-030)', () => {
    it('sends text, search type, status and dates, and reads only the page asked for', async () => {
      const { api, calls } = fake([{ status: 200, body: { items: [ROW], nextCursor: 'c2' } }]);
      const page = await api.search(
        {
          text: ' OPD00000007 ',
          searchType: 'UHID',
          status: 'ACTIVE',
          from: '2026-12-01T00:00:00Z',
          to: '2026-12-25T00:00:00Z',
        },
        null,
        25,
      );
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject({
        method: 'POST',
        url: '/api/v1/patients/search',
        body: {
          searchType: 'UHID',
          limit: 25,
          query: 'OPD00000007',
          status: 'ACTIVE',
          from: '2026-12-01T00:00:00Z',
          to: '2026-12-25T00:00:00Z',
        },
      });
      expect(calls[0]!.headers?.['Idempotency-Key']).toBeTruthy();
      expect(page.items.map((p) => p.uhid)).toEqual(['OPD00000007']);
      expect(page.nextCursor).toBe('c2');
    });

    it('follows the cursor only when the next page is asked for, and sends no empty filters', async () => {
      const { api, calls } = fake([{ status: 200, body: { items: [] } }]);
      const page = await api.search({ text: '  ' }, 'c2', 500);
      expect(calls[0]!.body).toEqual({ searchType: 'ALL', limit: 100, cursor: 'c2' });
      expect(page).toEqual({ items: [], nextCursor: null });
    });

    it('reads one export page with the export id header, filters, 100 rows and the cursor', async () => {
      const exportId = '0190a000-0000-4000-8000-0000000000e3';
      const signal = new AbortController().signal;
      const { api, calls } = fake([{ status: 200, body: { items: [ROW], nextCursor: 'c3' } }]);
      const page = await api.exportPatients({
        text: ' asha ',
        status: 'ACTIVE',
        exportId,
        cursor: 'c2',
        limit: 500,
        signal,
      });
      expect(calls[0]).toMatchObject({
        method: 'POST',
        url: '/api/v1/patients/search',
        headers: { 'X-Export-Id': exportId },
        body: { searchType: 'ALL', limit: 100, query: 'asha', status: 'ACTIVE', cursor: 'c2' },
        signal,
      });
      expect(calls[0]!.headers?.['Idempotency-Key']).toBeTruthy();
      expect(page).toEqual({
        rows: [expect.objectContaining({ uhid: 'OPD00000007' })],
        nextCursor: 'c3',
      });
    });

    it('refuses an export page without a valid export id before calling, and a refused page', async () => {
      const { api, calls } = fake([{ status: 403, body: {} }]);
      await expect(api.exportPatients({ exportId: 'x', cursor: null })).rejects.toMatchObject({
        code: 'not-allowed',
      });
      expect(calls).toHaveLength(0);
      await expect(
        api.exportPatients({ exportId: '0190a000-0000-4000-8000-0000000000e3', cursor: null }),
      ).rejects.toMatchObject({ code: 'not-allowed' });
    });

    it('sends an ABHA number as its 14 digits and nothing for an incomplete one (PAT-102)', async () => {
      const { api, calls } = fake([{ status: 200, body: { items: [ROW] } }]);
      await api.search({ text: '91-1234-5678-9012', searchType: 'ABHA_NUMBER' });
      expect(calls[0]!.body).toMatchObject({ searchType: 'ABHA_NUMBER', query: '91123456789012' });
      const none = await api.search({ text: '91-1234', searchType: 'ABHA_NUMBER' });
      expect(none).toEqual({ items: [], nextCursor: null });
      expect(calls).toHaveLength(1);
    });
  });
});
