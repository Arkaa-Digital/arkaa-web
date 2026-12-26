import {
  HttpErrorResponse,
  HttpHeaders,
  HttpResponse,
  type HttpClient,
} from '@angular/common/http';
import { NEVER, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AppError, toAppError } from './http-errors';
import { HttpPipelineApi, type PipelineError } from './pipelines-http';
import {
  HttpOrganisationApi,
  httpClientSend,
  type HttpCall,
  type HttpReply,
} from './organisation-http';
import { OrganisationError, type NewFacility, type ProfileInput } from './organisation';

const PROFILE = {
  code: 'DEMO',
  legalName: 'Demo Hospitals Pvt Ltd',
  displayName: 'Demo Hospital',
  primaryContact: {
    name: 'Asha Rao',
    designation: 'Administrator',
    mobile: '9000000001',
    email: 'admin@demo.test',
  },
  version: 3,
};

const EXPORT_ID = '0190a000-0000-4000-8000-0000000000e1';

const FACILITY = {
  id: '0190a000-0000-7000-8000-000000000001',
  code: 'MAIN',
  name: 'Demo Hospital Main',
  type: 'HOSPITAL',
  address: { line1: '1 MG Road', city: 'Bengaluru', pincode: '560001' },
  stateCode: '29',
  timezone: 'Asia/Kolkata',
  gstin: null,
  status: 'ACTIVE',
  inactiveFrom: null,
  version: 7,
};

const NEW_FACILITY: NewFacility = {
  code: 'CLINIC-1',
  name: 'City Clinic',
  type: 'CLINIC',
  stateCode: '29',
  timezone: '',
  hfrId: null,
  nabhStatus: 'NONE',
  gstin: null,
};

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const api = new HttpOrganisationApi(async (call) => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply');
    return reply;
  }, '/api/');
  return { api, calls };
}

describe('organisation HTTP adapter (CORE-006)', () => {
  it('reads the tenant profile and maps the primary contact', async () => {
    const { api, calls } = fake([{ status: 200, body: PROFILE, etag: '"3"' }]);
    const profile = await api.profile();
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/api/organisation/v1/profile' });
    expect(profile.code).toBe('DEMO');
    expect(profile.contact).toEqual(PROFILE.primaryContact);
    expect(profile.defaultTimezone).toBe('Asia/Kolkata');
    expect(profile.billingGstin).toBeNull();
  });

  it('saves the profile with If-Match from the version it read', async () => {
    const { api, calls } = fake([
      { status: 200, body: PROFILE, etag: '"3"' },
      { status: 200, body: { ...PROFILE, displayName: 'Demo', version: 4 }, etag: '"4"' },
    ]);
    const current = await api.profile();
    const input: ProfileInput = { ...current, displayName: 'Demo' };
    const saved = await api.updateProfile(input);
    expect(calls[1]).toMatchObject({
      method: 'PUT',
      url: '/api/organisation/v1/profile',
      headers: { 'If-Match': '"3"' },
    });
    expect(calls[1].body).toMatchObject({
      legalName: 'Demo Hospitals Pvt Ltd',
      displayName: 'Demo',
      primaryContact: PROFILE.primaryContact,
    });
    expect(saved.displayName).toBe('Demo');
  });

  it('lists facilities across cursor pages and maps status', async () => {
    const second = {
      ...FACILITY,
      id: 'f2',
      code: 'OLD',
      status: 'INACTIVE',
      inactiveFrom: '2026-12-01',
    };
    const { api, calls } = fake([
      { status: 200, body: { items: [FACILITY], nextCursor: 'MAIN' } },
      { status: 200, body: { items: [second], nextCursor: null } },
    ]);
    const facilities = await api.facilities();
    expect(calls.map((call) => call.url)).toEqual([
      '/api/organisation/v1/facilities',
      '/api/organisation/v1/facilities?cursor=MAIN',
    ]);
    expect(facilities.map((facility) => [facility.code, facility.active])).toEqual([
      ['MAIN', true],
      ['OLD', false],
    ]);
    expect(facilities[1].inactiveFrom).toBe('2026-12-01');
    expect(facilities[0].nabhStatus).toBe('NONE');
  });

  it('reads one facility page for an export with the export id header and the cursor', async () => {
    const { api, calls } = fake([{ status: 200, body: { items: [FACILITY], nextCursor: 'MAIN' } }]);
    const signal = new AbortController().signal;
    const page = await api.exportFacilities({
      exportId: EXPORT_ID,
      cursor: 'A',
      text: ' main ',
      signal,
    });
    expect(calls[0]).toEqual({
      method: 'GET',
      url: '/api/organisation/v1/facilities?search=main&cursor=A',
      headers: { 'X-Export-Id': EXPORT_ID },
      signal,
    });
    expect(page.rows.map((facility) => facility.code)).toEqual(['MAIN']);
    expect(page.nextCursor).toBe('MAIN');
  });

  it('refuses an export page without a valid export id before calling the service', async () => {
    const { api, calls } = fake([]);
    await expect(api.exportFacilities({ exportId: 'not-an-id', cursor: null })).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  it('fails an export page the service refuses, with no rows', async () => {
    const { api } = fake([{ status: 403, body: null }]);
    await expect(api.exportFacilities({ exportId: EXPORT_ID, cursor: null })).rejects.toThrow();
  });

  it('creates a facility with an address object, upper-case code and the tenant zone', async () => {
    const { api, calls } = fake([
      { status: 200, body: { ...PROFILE, defaultTimezone: 'Asia/Dubai' } },
      { status: 201, body: { ...FACILITY, ...NEW_FACILITY, id: 'f3' } },
    ]);
    await api.profile();
    const saved = await api.addFacility({ ...NEW_FACILITY, code: 'clinic-1' });
    expect(calls[1]).toMatchObject({ method: 'POST', url: '/api/organisation/v1/facilities' });
    expect(calls[1].body).toMatchObject({
      code: 'CLINIC-1',
      type: 'CLINIC',
      address: {},
      timezone: 'Asia/Dubai',
    });
    expect(saved.id).toBe('f3');
  });

  it('updates a facility with If-Match from its last read version', async () => {
    const { api, calls } = fake([
      { status: 200, body: { items: [FACILITY], nextCursor: null } },
      { status: 200, body: { ...FACILITY, name: 'Main', version: 8 } },
    ]);
    await api.facilities();
    await api.updateFacility(FACILITY.id, { ...NEW_FACILITY, code: 'MAIN', name: 'Main' });
    expect(calls[1]).toMatchObject({
      method: 'PUT',
      url: `/api/organisation/v1/facilities/${FACILITY.id}`,
      headers: { 'If-Match': '"7"' },
    });
    expect(calls[1].body).toMatchObject({ address: FACILITY.address, timezone: 'Asia/Kolkata' });
  });

  it('deactivates with an effective date', async () => {
    const { api, calls } = fake([
      { status: 200, body: { ...FACILITY, status: 'INACTIVE', inactiveFrom: '2026-12-31' } },
    ]);
    const saved = await api.deactivateFacility(FACILITY.id, '2026-12-31');
    expect(calls[0]).toMatchObject({
      method: 'PUT',
      url: `/api/organisation/v1/facilities/${FACILITY.id}/deactivation`,
      body: { effectiveDate: '2026-12-31' },
    });
    expect(saved.active).toBe(false);
  });

  it('maps 404, 409 and 400 to the screen error codes', async () => {
    const { api } = fake([
      { status: 404, body: { code: 'TEN-NOT-FOUND' } },
      { status: 409, body: { code: 'TEN-FACILITY-CONFLICT' } },
      { status: 400, body: { code: 'TEN-INVALID' } },
    ]);
    await expect(api.profile()).rejects.toEqual(new OrganisationError('not-found'));
    await expect(api.addFacility(NEW_FACILITY)).rejects.toMatchObject({ code: 'duplicate-code' });
    await expect(api.addFacility(NEW_FACILITY)).rejects.toMatchObject({ code: 'invalid' });
  });

  it('passes other failures on unchanged', async () => {
    const { api } = fake([{ status: 403, body: { code: 'SESSION-ACCESS-DENIED' } }]);
    await expect(api.profile()).rejects.toThrow(/403/);
  });
});

describe('httpClientSend', () => {
  const client = (reply: () => unknown) =>
    ({ get: reply, post: reply, put: reply, delete: reply }) as unknown as HttpClient;

  it('returns status, body and ETag of a success', async () => {
    const response = new HttpResponse({
      status: 200,
      body: { ok: true },
      headers: new HttpHeaders({ ETag: '"5"' }),
    });
    const send = httpClientSend(client(() => of(response)));
    await expect(send({ method: 'GET', url: '/api/x' })).resolves.toEqual({
      status: 200,
      body: { ok: true },
      etag: '"5"',
    });
  });

  it('sends a DELETE without a body', async () => {
    const calls: string[] = [];
    const http = {
      delete: (url: string) => {
        calls.push(url);
        return of(new HttpResponse({ status: 204, body: null }));
      },
    } as unknown as HttpClient;
    await expect(
      httpClientSend(http)({ method: 'DELETE', url: '/api/x/1' }),
    ).resolves.toMatchObject({ status: 204, body: null });
    expect(calls).toEqual(['/api/x/1']);
  });

  it('passes request headers and stops a request when its signal aborts', async () => {
    const seen: unknown[] = [];
    const http = {
      get: (_url: string, options: unknown) => {
        seen.push(options);
        return NEVER;
      },
    } as unknown as HttpClient;
    const controller = new AbortController();
    const pending = httpClientSend(http)({
      method: 'GET',
      url: '/api/x',
      headers: { 'X-Export-Id': 'e1' },
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(seen[0]).toMatchObject({ headers: { 'X-Export-Id': 'e1' } });
    await expect(
      httpClientSend(http)({ method: 'GET', url: '/api/x', signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(seen).toHaveLength(1);
  });

  it('turns a typed server error into a status reply and rethrows network errors', async () => {
    const conflict = new AppError('conflict', 409, 'Duplicate', 'TEN-FACILITY-CONFLICT');
    const send = httpClientSend(client(() => throwError(() => conflict)));
    await expect(send({ method: 'POST', url: '/api/x' })).resolves.toEqual({
      status: 409,
      body: { code: 'TEN-FACILITY-CONFLICT', errors: [] },
    });
    const offline = new AppError('network', 0, 'offline');
    const failing = httpClientSend(client(() => throwError(() => offline)));
    await expect(failing({ method: 'GET', url: '/api/x' })).rejects.toBe(offline);
  });

  it('passes the problem errors through the error interceptor to the adapter', async () => {
    const problem = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'HUB-PIPELINE-INVALID',
        errors: ['/steps/0/connector: an allowed tenant connector is required'],
      },
    });
    const send = httpClientSend(client(() => throwError(() => toAppError(problem))));
    const reply = await send({ method: 'POST', url: '/api/workflow/v1/pipelines', body: {} });
    expect(reply.status).toBe(422);
    const api = new HttpPipelineApi(async () => reply, '/api/');
    const failure = (await api.upload('{}').catch((e: unknown) => e)) as PipelineError;
    expect(failure.issues).toEqual([
      { path: '/steps/0/connector', message: 'an allowed tenant connector is required' },
    ]);
  });
});
