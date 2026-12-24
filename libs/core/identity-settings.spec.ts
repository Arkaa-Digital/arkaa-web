import { describe, expect, it } from 'vitest';
import {
  IDENTITY_DEFAULTS,
  IdentitySettingsError,
  InMemoryIdentitySettingsApi,
  NO_SIGN_IN,
  validateIdentitySettings,
} from './identity-settings';

describe('validateIdentitySettings', () => {
  it('accepts the secure defaults with single sign-on off', () => {
    expect(validateIdentitySettings(IDENTITY_DEFAULTS)).toEqual({});
  });

  it('needs an enabled provider before single sign-on is switched on', () => {
    expect(validateIdentitySettings({ ...IDENTITY_DEFAULTS, ssoEnabled: true }, 0)).toEqual({
      ssoEnabled: 'Enable a tested provider below first',
    });
    expect(validateIdentitySettings({ ...IDENTITY_DEFAULTS, ssoEnabled: true }, 1)).toEqual({});
  });

  it('refuses switching off every way to sign in', () => {
    expect(validateIdentitySettings({ ...IDENTITY_DEFAULTS, passwordSignIn: false })).toEqual({
      passwordSignIn: NO_SIGN_IN,
    });
    expect(
      validateIdentitySettings({ ...IDENTITY_DEFAULTS, ssoEnabled: true, passwordSignIn: false }),
    ).toEqual({});
  });

  it('refuses a password policy weaker than the defaults', () => {
    const errors = validateIdentitySettings({
      ...IDENTITY_DEFAULTS,
      passwordMinLength: 8,
      lockAfterFailedAttempts: 10,
      passwordMaxAgeDays: 365,
    });
    expect(errors).toEqual({
      passwordMinLength: 'Enter a whole number from 12 to 64',
      lockAfterFailedAttempts: 'Enter a whole number from 3 to 5',
      passwordMaxAgeDays: 'Enter a whole number from 30 to 90',
    });
  });
});

describe('InMemoryIdentitySettingsApi', () => {
  it('saves a stricter policy and records who changed it', async () => {
    const api = new InMemoryIdentitySettingsApi();
    api.user = 'Ravi Kumar';
    const before = await api.get();
    const after = await api.save({ ...before.settings, passwordMinLength: 14 }, before.version);
    expect(after.settings.passwordMinLength).toBe(14);
    expect(after.changes.passwordMinLength?.by).toBe('Ravi Kumar');
    expect(after.version).toBe(before.version + 1);
  });

  it('keeps single sign-on off while no provider is enabled', async () => {
    const api = new InMemoryIdentitySettingsApi();
    api.enabledProviders = () => 0;
    const before = await api.get();
    await expect(
      api.save({ ...before.settings, passwordSignIn: false }, before.version),
    ).rejects.toBeInstanceOf(IdentitySettingsError);
    expect((await api.get()).settings.passwordSignIn).toBe(true);
    expect(api.switches.passwordSignIn()).toBe(true);
    expect(api.switches.ssoEnabled()).toBe(true);
  });

  it('refuses a save based on an old version', async () => {
    const api = new InMemoryIdentitySettingsApi();
    const before = await api.get();
    await api.save(before.settings, before.version);
    await expect(api.save(before.settings, before.version)).rejects.toThrow('Someone else changed');
  });
});
