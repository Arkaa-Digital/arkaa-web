import { Injectable } from '@angular/core';

/**
 * Identity settings (CORE-035, GET/PUT /api/v1/identity/settings): single sign-on as a tenant
 * setting and the password policy. The login server is never shown; a client secret is never
 * part of this model.
 */
export interface IdentitySettings {
  ssoEnabled: boolean;
  /** Name shown on the sign-in button, e.g. "City Care staff account". */
  providerName: string;
  /** Issuer or discovery address of the organisation's sign-in service. */
  signInAddress: string;
  passwordMinLength: number;
  lockAfterFailedAttempts: number;
  passwordMaxAgeDays: number;
}

export type IdentityField = keyof IdentitySettings;

/** Who last changed a value and when; null means the value is still the default. */
export interface IdentityChange {
  by: string;
  at: string;
}

export interface IdentitySettingsDetail {
  settings: IdentitySettings;
  changes: Partial<Record<IdentityField, IdentityChange>>;
  version: number;
}

/** Secure login defaults (DEP-016). The policy may only be made stricter than these. */
export const IDENTITY_DEFAULTS: IdentitySettings = {
  ssoEnabled: false,
  providerName: '',
  signInAddress: '',
  passwordMinLength: 12,
  lockAfterFailedAttempts: 5,
  passwordMaxAgeDays: 90,
};

/** Allowed ranges: never weaker than the defaults. */
export const PASSWORD_LIMITS = {
  passwordMinLength: { min: 12, max: 64 },
  lockAfterFailedAttempts: { min: 3, max: 5 },
  passwordMaxAgeDays: { min: 30, max: 90 },
} as const;

export type IdentityErrors = Partial<Record<IdentityField, string>>;

/** Plain-language checks before a save; an empty result means the settings can be sent. */
export function validateIdentitySettings(settings: IdentitySettings): IdentityErrors {
  const errors: IdentityErrors = {};
  if (settings.ssoEnabled) {
    if (!settings.providerName.trim()) errors.providerName = 'Enter the name staff will see';
    const address = settings.signInAddress.trim();
    if (!address) errors.signInAddress = 'Enter the sign-in address';
    else if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(address))
      errors.signInAddress = 'Enter a secure address that starts with https://';
  }
  for (const [field, range] of Object.entries(PASSWORD_LIMITS) as [
    keyof typeof PASSWORD_LIMITS,
    { min: number; max: number },
  ][]) {
    const value = settings[field];
    if (!Number.isInteger(value) || value < range.min || value > range.max)
      errors[field] = `Enter a whole number from ${range.min} to ${range.max}`;
  }
  return errors;
}

/** The sign-in service could not be reached or did not answer as expected. */
export class IdentitySettingsError extends Error {
  constructor(
    readonly field: IdentityField | null,
    message: string,
  ) {
    super(message);
  }
}

/** Port for the identity settings API (CORE-035). */
export abstract class IdentitySettingsApi {
  abstract get(): Promise<IdentitySettingsDetail>;
  /** Saves all values; turning single sign-on on tests the sign-in address first. */
  abstract save(
    settings: IdentitySettings,
    expectedVersion: number,
  ): Promise<IdentitySettingsDetail>;
}

const CHANGED: IdentityChange = { by: 'Asha Sharma', at: '2026-12-10T16:02:00+05:30' };

/** Synthetic data only, until CORE-035 merges. Addresses on `.invalid` fail the connection test. */
@Injectable()
export class InMemoryIdentitySettingsApi extends IdentitySettingsApi {
  private detail: IdentitySettingsDetail = {
    settings: {
      ...IDENTITY_DEFAULTS,
      ssoEnabled: true,
      providerName: 'City Care staff account',
      signInAddress: 'https://login.citycare.example',
    },
    changes: { ssoEnabled: CHANGED, providerName: CHANGED, signInAddress: CHANGED },
    version: 1,
  };

  /** Name recorded on changes made through this adapter. */
  user = 'You';

  async get(): Promise<IdentitySettingsDetail> {
    return structuredClone(this.detail);
  }

  async save(settings: IdentitySettings, expectedVersion: number): Promise<IdentitySettingsDetail> {
    if (expectedVersion !== this.detail.version)
      throw new IdentitySettingsError(
        null,
        'Someone else changed these settings. Reload and try again.',
      );
    const errors = validateIdentitySettings(settings);
    const first = Object.entries(errors)[0];
    if (first) throw new IdentitySettingsError(first[0] as IdentityField, first[1]);
    if (settings.ssoEnabled && new URL(settings.signInAddress).hostname.endsWith('.invalid'))
      throw new IdentitySettingsError(
        'signInAddress',
        'The sign-in address did not answer. Check it with your IT team; the stored setting is kept.',
      );
    const at = new Date().toISOString();
    const changes = { ...this.detail.changes };
    for (const field of Object.keys(settings) as IdentityField[])
      if (settings[field] !== this.detail.settings[field]) changes[field] = { by: this.user, at };
    this.detail = { settings: { ...settings }, changes, version: this.detail.version + 1 };
    return this.get();
  }
}
