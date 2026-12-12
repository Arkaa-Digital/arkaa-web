import { describe, expect, it } from 'vitest';
import { FacilitySelectionError, HttpFacilitySelectionApi } from './facility-selection-http';
import type { HttpCall, HttpReply } from './organisation-http';

const FACILITY = '0190a000-0000-7000-8000-000000000001';

function fake(replies: Record<string, HttpReply>) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    return replies[`${call.method} ${call.url}`] ?? { status: 500, body: null };
  };
  return { calls, api: new HttpFacilitySelectionApi(send, '/api/') };
}

describe('HttpFacilitySelectionApi (shell sign-in step 3 on CORE-007)', () => {
  it('selects a facility and reads the effective permissions with the signed selection', async () => {
    const { api, calls } = fake({
      'POST /api/auth/v1/me/facility': { status: 200, body: { facilityToken: 'signed' } },
      'GET /api/auth/v1/me/permissions': {
        status: 200,
        body: ['TEN.ORG.VIEW', 'CFG.SETTINGS.VIEW'],
      },
    });
    expect(await api.select(FACILITY)).toEqual({
      facilityToken: 'signed',
      permissions: ['TEN.ORG.VIEW', 'CFG.SETTINGS.VIEW'],
    });
    expect(calls).toEqual([
      { method: 'POST', url: '/api/auth/v1/me/facility', body: { facilityId: FACILITY } },
      {
        method: 'GET',
        url: '/api/auth/v1/me/permissions',
        headers: { 'X-Facility-Token': 'signed', 'X-Facility-Id': FACILITY },
      },
    ]);
  });

  it('refuses a facility without an active assignment', async () => {
    const { api } = fake({ 'POST /api/auth/v1/me/facility': { status: 403, body: {} } });
    await expect(api.select(FACILITY)).rejects.toEqual(new FacilitySelectionError('not-assigned'));
  });

  it('asks for a new sign-in when the bearer session has ended', async () => {
    const { api } = fake({
      'POST /api/auth/v1/me/facility': { status: 200, body: { facilityToken: 'signed' } },
      'GET /api/auth/v1/me/permissions': { status: 401, body: {} },
    });
    await expect(api.select(FACILITY)).rejects.toEqual(new FacilitySelectionError('session-ended'));
  });

  it('stops on a response off the contract', async () => {
    const { api } = fake({
      'POST /api/auth/v1/me/facility': { status: 200, body: { facilityToken: 'signed' } },
      'GET /api/auth/v1/me/permissions': { status: 200, body: [1, 2] },
    });
    await expect(api.select(FACILITY)).rejects.toThrow('permissions must be a list of codes');
    const missing = fake({ 'POST /api/auth/v1/me/facility': { status: 200, body: {} } });
    await expect(missing.api.select(FACILITY)).rejects.toThrow('facilityToken missing');
    const failed = fake({});
    await expect(failed.api.select(FACILITY)).rejects.toThrow('Auth service answered 500');
  });
});
