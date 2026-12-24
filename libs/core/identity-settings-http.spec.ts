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

const loaded = () => [{ status: 200, body: SETTINGS }];

describe('HttpIdentitySettingsApi', () => {
  it('reads the settings without any secret', async () => {
    const { api, calls } = fake(loaded());
    const detail = await api.get();
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['GET /api/v1/identity/settings']);
    expect(detail.settings).toEqual({
      ssoEnabled: true,
      passwordSignIn: true,
      passwordMinLength: 14,
      lockAfterFailedAttempts: 4,
      passwordMaxAgeDays: 60,
    });
    expect(detail.changes).toEqual({});
    expect(JSON.stringify(detail)).not.toContain('secret');
  });

  it('uses the secure defaults when the service returns no policy', async () => {
    const { api } = fake([{ status: 200, body: { ssoEnabled: false } }]);
    const { settings } = await api.get();
    expect(settings).toMatchObject({
      ssoEnabled: false,
      passwordSignIn: true,
      passwordMinLength: 12,
      lockAfterFailedAttempts: 5,
      passwordMaxAgeDays: 90,
    });
  });

  it('saves the two sign-in switches and sends every other stored value back as read', async () => {
    const { api, calls } = fake([...loaded(), { status: 200, body: SETTINGS }, ...loaded()]);
    const detail = await api.get();
    const saved = await api.save(
      { ...detail.settings, ssoEnabled: true, passwordSignIn: false },
      detail.version,
    );
    expect(calls[1]).toEqual({
      method: 'PUT',
      url: '/api/v1/identity/settings',
      body: { ...SETTINGS, ssoEnabled: true, localLoginEnabled: false },
    });
    expect(saved.version).toBe(detail.version + 1);
  });

  it('keeps a stored policy outside the screen limits and still saves single sign-on', async () => {
    const strict = {
      ...SETTINGS,
      passwordPolicy: { minLength: 20, lockoutThreshold: 10, maxAgeDays: 0 },
    };
    const { api, calls } = fake([
      { status: 200, body: strict },
      { status: 200, body: strict },
      { status: 200, body: strict },
    ]);
    const detail = await api.get();
    await api.save({ ...detail.settings, ssoEnabled: false }, detail.version);
    expect(calls[1]!.body).toEqual({ ...strict, ssoEnabled: false, localLoginEnabled: true });
  });

  it('refuses a stale version and any policy change before calling the service', async () => {
    const { api, calls } = fake(loaded());
    const detail = await api.get();
    await expect(api.save(detail.settings, detail.version - 1)).rejects.toBeInstanceOf(
      IdentitySettingsError,
    );
    await expect(
      api.save({ ...detail.settings, passwordMinLength: 16 }, detail.version),
    ).rejects.toMatchObject({ field: 'passwordMinLength' });
    expect(calls).toHaveLength(1);
  });

  it('explains a refusal that would leave no way to sign in, and a missing permission', async () => {
    const { api } = fake([...loaded(), { status: 422, body: {} }, { status: 422, body: {} }]);
    const detail = await api.get();
    await expect(api.save(detail.settings, detail.version)).rejects.toMatchObject({
      field: 'ssoEnabled',
    });
    await expect(
      api.save({ ...detail.settings, passwordSignIn: false }, detail.version),
    ).rejects.toMatchObject({ field: 'passwordSignIn' });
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
