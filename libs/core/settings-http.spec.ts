import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { SettingsError, type SettingKey } from './settings';
import { HttpSettingsApi, settingsSessionScope } from './settings-http';

const KEY: SettingKey = {
  key: 'cfg:bill.discount.max_percent_without_approval',
  name: 'Discount without approval (%)',
  module: 'BIL',
  description: 'Highest discount a cashier may give without approval.',
  type: 'number',
  defaultValue: 10,
  min: 0,
  max: 100,
  requiresApproval: false,
};
const SCOPE = {
  signed: true,
  facilityId: 'f1',
  facilityName: 'Main Hospital',
  departments: [{ id: 'd1', name: 'Billing' }],
};
const BASE = `/api/configuration/v1/settings/${encodeURIComponent(KEY.key)}/overrides`;

function fake(replies: Record<string, HttpReply>, scope = SCOPE) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    return replies[`${call.method} ${call.url}`] ?? { status: 200, body: [] };
  };
  return {
    calls,
    api: new HttpSettingsApi(
      send,
      '/api/',
      [KEY],
      () => scope,
      () => 'req-1',
    ),
  };
}

describe('HttpSettingsApi (CFG-S01 on CORE-031)', () => {
  it('lists catalog keys by module and filters by the search term', async () => {
    const { api } = fake({});
    expect(await api.listKeys('discount')).toEqual([{ module: 'BIL', keys: [KEY] }]);
    expect(await api.listKeys('nothing')).toEqual([]);
  });

  it('reads the latest active revision per level and skips cleared levels', async () => {
    const { api } = fake({
      [`GET ${BASE}/TENANT/versions`]: {
        status: 200,
        body: [
          { id: 'r2', value: 8, cleared: false },
          { id: 'r1', value: 9, cleared: false },
        ],
      },
      [`GET ${BASE}/FACILITY/versions`]: {
        status: 200,
        body: [{ id: 'r3', value: 5, cleared: true }],
      },
    });
    const detail = await api.get(KEY.key);
    expect(detail.overrides).toEqual([
      {
        level: 'tenant',
        scopeId: null,
        scopeName: 'Tenant',
        value: 8,
        pendingValue: null,
        version: 2,
      },
    ]);
  });

  it('loads a facility session without department history', async () => {
    const { api, calls } = fake(
      {
        [`GET ${BASE}/DEPARTMENT/versions`]: { status: 400, body: { code: 'SCOPE' } },
        [`GET ${BASE}/FACILITY/versions`]: {
          status: 200,
          body: [{ id: 'r5', value: 4, cleared: false }],
        },
      },
      { ...SCOPE, departments: [] },
    );
    const detail = await api.get(KEY.key);
    expect(detail.overrides.map((o) => [o.level, o.value])).toEqual([['facility', 4]]);
    expect(calls.map((c) => c.url)).not.toContain(`${BASE}/DEPARTMENT/versions`);
  });

  it('sets an override with the newest revision and a request key', async () => {
    const { api, calls } = fake({
      [`GET ${BASE}/TENANT/versions`]: {
        status: 200,
        body: [
          { id: 'r2', value: 8, cleared: false },
          { id: 'r1', value: 9, cleared: false },
        ],
      },
    });
    await api.get(KEY.key);
    await api.setOverride(KEY.key, {
      level: 'tenant',
      scopeId: null,
      value: 7,
      expectedVersion: 2,
    });
    const put = calls.find((c) => c.method === 'PUT');
    expect(put).toEqual({
      method: 'PUT',
      url: `${BASE}/TENANT`,
      body: { value: 7 },
      headers: { 'Idempotency-Key': 'req-1', 'If-Match': '"r2"' },
    });
  });

  it('uses "none" for the first change at a level', async () => {
    const { api, calls } = fake({});
    await api.get(KEY.key);
    await api.setOverride(KEY.key, {
      level: 'facility',
      scopeId: 'f1',
      value: 4,
      expectedVersion: 0,
    });
    expect(calls.find((c) => c.method === 'PUT')?.headers?.['If-Match']).toBe('"none"');
  });

  it('maps a stale revision, another facility and service refusals to screen errors', async () => {
    const { api } = fake({ [`PUT ${BASE}/TENANT`]: { status: 409, body: {} } });
    await api.get(KEY.key);
    await expect(
      api.setOverride(KEY.key, { level: 'facility', scopeId: 'f2', value: 4, expectedVersion: 0 }),
    ).rejects.toEqual(new SettingsError('invalid-scope'));
    await expect(
      api.setOverride(KEY.key, { level: 'tenant', scopeId: null, value: 4, expectedVersion: 3 }),
    ).rejects.toEqual(new SettingsError('conflict'));
    await expect(
      api.setOverride(KEY.key, { level: 'tenant', scopeId: null, value: 4, expectedVersion: 0 }),
    ).rejects.toEqual(new SettingsError('conflict'));
    await expect(api.get('cfg:unknown')).rejects.toEqual(new SettingsError('unknown-key'));
  });

  it('loads a tenant-only key when the service refuses the other levels', async () => {
    const { api } = fake({
      [`GET ${BASE}/TENANT/versions`]: {
        status: 200,
        body: [{ id: 'r1', value: 6, cleared: false }],
      },
      [`GET ${BASE}/FACILITY/versions`]: { status: 400, body: { code: 'CFG-INVALID-VALUE' } },
      [`GET ${BASE}/DEPARTMENT/versions`]: { status: 400, body: { code: 'CFG-INVALID-VALUE' } },
    });
    const detail = await api.get(KEY.key);
    expect(detail.overrides.map((o) => [o.level, o.value])).toEqual([['tenant', 6]]);
  });

  it('still reports other history failures', async () => {
    const { api } = fake({ [`GET ${BASE}/TENANT/versions`]: { status: 404, body: {} } });
    await expect(api.get(KEY.key)).rejects.toEqual(new SettingsError('unknown-key'));
  });

  it('reads and sets a department override in a session with a signed department', async () => {
    const { api, calls } = fake(
      {
        [`GET ${BASE}/DEPARTMENT/versions`]: {
          status: 200,
          body: [{ id: 'r7', value: 3, cleared: false }],
        },
      },
      settingsSessionScope(
        { id: 'f1', name: 'Main Hospital' },
        { facilityId: 'f1', departmentId: 'd9' },
      ),
    );
    const detail = await api.get(KEY.key);
    expect(detail.overrides).toEqual([
      expect.objectContaining({ level: 'department', scopeId: 'd9', value: 3, version: 1 }),
    ]);
    await api.setOverride(KEY.key, {
      level: 'department',
      scopeId: 'd9',
      value: 2,
      expectedVersion: 1,
    });
    expect(calls.find((c) => c.method === 'PUT')).toEqual(
      expect.objectContaining({
        url: `${BASE}/DEPARTMENT`,
        headers: expect.objectContaining({ 'If-Match': '"r7"' }),
      }),
    );
  });

  it('builds the live scope only for the bearer facility', () => {
    const main = { id: 'f1', name: 'Main Hospital' };
    expect(settingsSessionScope(main, { facilityId: 'f1', departmentId: 'd9' })).toEqual({
      signed: true,
      facilityId: 'f1',
      facilityName: 'Main Hospital',
      departments: [{ id: 'd9', name: 'Signed department' }],
    });
    const unsigned = { signed: false, facilityId: '', facilityName: '', departments: [] };
    expect(
      settingsSessionScope(
        { id: 'f2', name: 'City Clinic' },
        { facilityId: 'f1', departmentId: 'd9' },
      ),
    ).toEqual(unsigned);
    expect(settingsSessionScope(main, null)).toEqual(unsigned);
    expect(settingsSessionScope(null, { facilityId: 'f1' })).toEqual(unsigned);
  });

  it('sends no request after a switch away from the bearer facility', async () => {
    const claims = { facilityId: 'f1', departmentId: 'd9' };
    let selected = { id: 'f1', name: 'Main Hospital' };
    const calls: HttpCall[] = [];
    const send = async (call: HttpCall): Promise<HttpReply> => {
      calls.push(call);
      return { status: 200, body: [{ id: 'r1', value: 3, cleared: false }] };
    };
    const api = new HttpSettingsApi(send, '/api/', [KEY], () =>
      settingsSessionScope(selected, claims),
    );
    const before = await api.get(KEY.key);
    expect(before.overrides.map((o) => o.scopeId)).toEqual([null, 'f1', 'd9']);
    selected = { id: 'f2', name: 'City Clinic' };
    const sent = calls.length;
    await expect(api.get(KEY.key)).rejects.toEqual(new SettingsError('invalid-scope'));
    await expect(
      api.setOverride(KEY.key, {
        level: 'department',
        scopeId: 'd9',
        value: 2,
        expectedVersion: 1,
      }),
    ).rejects.toEqual(new SettingsError('invalid-scope'));
    expect(calls.length).toBe(sent);
    expect(await api.departments('f2')).toEqual([]);
  });

  it('offers only the session facility departments', async () => {
    const { api } = fake({});
    expect(await api.departments('f1')).toEqual(SCOPE.departments);
    expect(await api.departments('f2')).toEqual([]);
  });
});
