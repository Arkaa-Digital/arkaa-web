import { describe, expect, it } from 'vitest';
import {
  IDENTITY_DEFAULTS,
  IdentitySettingsError,
  InMemoryIdentitySettingsApi,
  validateIdentitySettings,
} from './identity-settings';

describe('validateIdentitySettings', () => {
  it('accepts the secure defaults with single sign-on off', () => {
    expect(validateIdentitySettings(IDENTITY_DEFAULTS)).toEqual({});
  });

  it('needs a name and a secure address before single sign-on is switched on', () => {
    expect(
      validateIdentitySettings({
        ...IDENTITY_DEFAULTS,
        ssoEnabled: true,
        signInAddress: 'http://x.example',
      }),
    ).toEqual({
      providerName: 'Enter the name staff will see',
      signInAddress: 'Enter a secure address that starts with https://',
    });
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

  it('keeps single sign-on as it was when the address does not answer', async () => {
    const api = new InMemoryIdentitySettingsApi();
    const before = await api.get();
    await expect(
      api.save({ ...before.settings, signInAddress: 'https://login.down.invalid' }, before.version),
    ).rejects.toBeInstanceOf(IdentitySettingsError);
    expect((await api.get()).settings.signInAddress).toBe('https://login.citycare.example');
  });

  it('refuses a save based on an old version', async () => {
    const api = new InMemoryIdentitySettingsApi();
    const before = await api.get();
    await api.save(before.settings, before.version);
    await expect(api.save(before.settings, before.version)).rejects.toThrow('Someone else changed');
  });
});
