import { Injectable } from '@angular/core';

/**
 * Identity settings (CORE-035, GET/PUT /api/v1/identity/settings): single sign-on and password
 * sign-in as tenant settings, and the password policy. Providers are kept apart (see
 * identity-providers); a client secret is never part of this model.
 */
export interface IdentitySettings {
  /** Staff may sign in with each enabled provider. */
  ssoEnabled: boolean;
  /** Staff may sign in with a password; keep on while any administrator has no provider account. */
  passwordSignIn: boolean;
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
  passwordSignIn: true,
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

export const NO_SIGN_IN =
  'That change would leave staff without a working way to sign in. The stored setting is kept.';

/**
 * Plain-language checks before a save; an empty result means the settings can be sent. Single
 * sign-on needs an enabled provider; with neither way on, nobody could sign in.
 */
export function validateIdentitySettings(
  settings: IdentitySettings,
  enabledProviders = 1,
): IdentityErrors {
  const errors: IdentityErrors = {};
  if (settings.ssoEnabled && enabledProviders < 1)
    errors.ssoEnabled = 'Enable a tested provider below first';
  else if (!settings.passwordSignIn && !settings.ssoEnabled) errors.passwordSignIn = NO_SIGN_IN;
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

/** Synthetic data only, for screens without the live service. */
@Injectable()
export class InMemoryIdentitySettingsApi extends IdentitySettingsApi {
  private detail: IdentitySettingsDetail = {
    settings: { ...IDENTITY_DEFAULTS, ssoEnabled: true },
    changes: { ssoEnabled: CHANGED, passwordMaxAgeDays: CHANGED },
    version: 1,
  };

  /** Name recorded on changes made through this adapter. */
  user = 'You';

  /** Enabled providers, for the rule that single sign-on needs one (set by the screen's wiring). */
  enabledProviders: () => number = () => 1;

  /** Current switches, for the in-memory providers' sign-in rule. */
  readonly switches = {
    passwordSignIn: () => this.detail.settings.passwordSignIn,
    ssoEnabled: () => this.detail.settings.ssoEnabled,
  };

  async get(): Promise<IdentitySettingsDetail> {
    return structuredClone(this.detail);
  }

  async save(settings: IdentitySettings, expectedVersion: number): Promise<IdentitySettingsDetail> {
    if (expectedVersion !== this.detail.version)
      throw new IdentitySettingsError(
        null,
        'Someone else changed these settings. Reload and try again.',
      );
    const errors = validateIdentitySettings(settings, this.enabledProviders());
    const first = Object.entries(errors)[0];
    if (first) throw new IdentitySettingsError(first[0] as IdentityField, first[1]);
    const at = new Date().toISOString();
    const changes = { ...this.detail.changes };
    for (const field of Object.keys(settings) as IdentityField[])
      if (settings[field] !== this.detail.settings[field]) changes[field] = { by: this.user, at };
    this.detail = { settings: { ...settings }, changes, version: this.detail.version + 1 };
    return this.get();
  }
}
