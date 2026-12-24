import { describe, expect, it } from 'vitest';
import { IdentitySettingsError } from './identity-settings';
import { HttpIdentitySettingsApi } from './identity-settings-http';
import type { HttpCall, HttpReply } from './organisation-http';

const BASE = '/api/';
const SETTINGS = {
  ssoEnabled: true,
  localLoginEnabled: true,
  sessionIdleTimeoutMinutes: 30,
  passwordPolicy: { minLength: 14, requireDigit: true, lockoutThreshold: 4, maxAgeDays: 60 },
};
const PROVIDERS = [
  { id: 'p1', displayName: 'Old account', issuer: 'https://old.example', enabled: false },
  {
    id: 'p2',
    displayName: 'City Care staff',
    issuer: 'https://login.citycare.example',
    enabled: true,
  },
];

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpIdentitySettingsApi(send, BASE) };
}

const loaded = () => [
  { status: 200, body: SETTINGS },
  { status: 200, body: PROVIDERS },
];

describe('HttpIdentitySettingsApi', () => {
  it('reads the settings and shows the enabled provider without any secret', async () => {
    const { api, calls } = fake(loaded());
    const detail = await api.get();
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /api/v1/identity/settings',
      'GET /api/v1/identity/providers',
    ]);
    expect(detail.settings).toEqual({
      ssoEnabled: true,
      providerName: 'City Care staff',
      signInAddress: 'https://login.citycare.example',
      passwordMinLength: 14,
      lockAfterFailedAttempts: 4,
      passwordMaxAgeDays: 60,
    });
    expect(detail.changes).toEqual({});
    expect(JSON.stringify(detail)).not.toContain('secret');
  });

  it('uses the secure defaults when the service returns no policy or provider', async () => {
    const { api } = fake([
      { status: 200, body: { ssoEnabled: false, localLoginEnabled: true } },
      { status: 200, body: [] },
    ]);
    const { settings } = await api.get();
    expect(settings).toMatchObject({
      ssoEnabled: false,
      providerName: '',
      passwordMinLength: 12,
      lockAfterFailedAttempts: 5,
      passwordMaxAgeDays: 90,
    });
  });

  it('saves single sign-on and the policy, keeping the fields this screen does not edit', async () => {
    const { api, calls } = fake([...loaded(), { status: 200, body: SETTINGS }, ...loaded()]);
    const detail = await api.get();
    const saved = await api.save(
      { ...detail.settings, ssoEnabled: false, passwordMinLength: 16 },
      detail.version,
    );
    expect(calls[2]).toEqual({
      method: 'PUT',
      url: '/api/v1/identity/settings',
      body: {
        ssoEnabled: false,
        localLoginEnabled: true,
        sessionIdleTimeoutMinutes: 30,
        passwordPolicy: { minLength: 16, requireDigit: true, lockoutThreshold: 4, maxAgeDays: 60 },
      },
    });
    expect(saved.version).toBe(detail.version + 1);
  });

  it('refuses a changed provider name or address and sends nothing', async () => {
    const { api, calls } = fake(loaded());
    const detail = await api.get();
    await expect(
      api.save({ ...detail.settings, signInAddress: 'https://other.example' }, detail.version),
    ).rejects.toMatchObject({ field: 'signInAddress' });
    expect(calls).toHaveLength(2);
  });

  it('refuses a stale version and a weaker policy before calling the service', async () => {
    const { api, calls } = fake(loaded());
    const detail = await api.get();
    await expect(api.save(detail.settings, detail.version - 1)).rejects.toBeInstanceOf(
      IdentitySettingsError,
    );
    await expect(
      api.save({ ...detail.settings, passwordMinLength: 8 }, detail.version),
    ).rejects.toMatchObject({ field: 'passwordMinLength' });
    expect(calls).toHaveLength(2);
  });

  it('explains a refusal that would leave no way to sign in, and a missing permission', async () => {
    const { api } = fake([...loaded(), { status: 422, body: {} }]);
    const detail = await api.get();
    await expect(api.save(detail.settings, detail.version)).rejects.toMatchObject({
      field: 'ssoEnabled',
    });
    const denied = fake([{ status: 403, body: {} }]);
    await expect(denied.api.get()).rejects.toMatchObject({
      field: null,
      message: 'You do not have permission to change sign-in settings.',
    });
  });

  it('reports an unexpected answer as an error', async () => {
    const { api } = fake([{ status: 500, body: {} }]);
    await expect(api.get()).rejects.toThrow('Auth service answered 500');
  });
});
