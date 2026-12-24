import type { HttpCall, HttpSend } from './organisation-http';
import {
  IDENTITY_DEFAULTS,
  IdentitySettingsApi,
  IdentitySettingsError,
  validateIdentitySettings,
  type IdentityField,
  type IdentitySettings,
  type IdentitySettingsDetail,
} from './identity-settings';

/**
 * Security screen on the CORE-035 identity settings of the auth service. Single sign-on and the
 * password policy are saved through PUT /v1/identity/settings; the provider shown is the first
 * enabled provider of the tenant (no client secret is ever read). Provider details are not
 * changed from this screen: a changed name or address is refused and the stored one is kept.
 * The service keeps no change history per field, so none is shown.
 */
type Body = Record<string, unknown>;

const NOT_ALLOWED = 'You do not have permission to change sign-in settings.';
const NO_SIGN_IN =
  'That change would leave staff without a working way to sign in. The stored setting is kept.';
const PROVIDER_FIXED =
  'The sign-in provider cannot be changed from this screen. The stored provider is kept.';

const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) ? value : fallback;

export class HttpIdentitySettingsApi extends IdentitySettingsApi {
  /** Last settings read from the service; fields this screen does not edit are sent back as read. */
  private stored: Body = {};
  private shown: IdentitySettings = { ...IDENTITY_DEFAULTS };
  private version = 0;

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(path: string): string {
    return `${this.apiBaseUrl}v1/identity/${path}`;
  }

  private async call(call: HttpCall): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    if (reply.status === 403) throw new IdentitySettingsError(null, NOT_ALLOWED);
    if (reply.status === 422) throw new IdentitySettingsError('ssoEnabled', NO_SIGN_IN);
    throw new Error(`Auth service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  async get(): Promise<IdentitySettingsDetail> {
    const settings = ((await this.call({ method: 'GET', url: this.url('settings') })) ??
      {}) as Body;
    const list = await this.call({ method: 'GET', url: this.url('providers') });
    const providers = Array.isArray(list) ? (list as Body[]) : [];
    const provider = providers.find((p) => p['enabled'] === true) ?? providers[0];
    const policy = (settings['passwordPolicy'] ?? {}) as Body;
    this.stored = settings;
    this.shown = {
      ssoEnabled: settings['ssoEnabled'] === true,
      providerName: provider ? String(provider['displayName'] ?? '') : '',
      signInAddress: provider ? String(provider['issuer'] ?? '') : '',
      passwordMinLength: num(policy['minLength'], IDENTITY_DEFAULTS.passwordMinLength),
      lockAfterFailedAttempts: num(
        policy['lockoutThreshold'],
        IDENTITY_DEFAULTS.lockAfterFailedAttempts,
      ),
      passwordMaxAgeDays: num(policy['maxAgeDays'], IDENTITY_DEFAULTS.passwordMaxAgeDays),
    };
    this.version += 1;
    return { settings: { ...this.shown }, changes: {}, version: this.version };
  }

  async save(settings: IdentitySettings, expectedVersion: number): Promise<IdentitySettingsDetail> {
    if (expectedVersion !== this.version)
      throw new IdentitySettingsError(
        null,
        'Someone else changed these settings. Reload and try again.',
      );
    const errors = validateIdentitySettings(settings);
    const first = Object.entries(errors)[0];
    if (first) throw new IdentitySettingsError(first[0] as IdentityField, first[1]);
    for (const field of ['providerName', 'signInAddress'] as const)
      if (settings[field].trim() !== this.shown[field].trim())
        throw new IdentitySettingsError(field, PROVIDER_FIXED);
    const policy = (this.stored['passwordPolicy'] ?? {}) as Body;
    const body: Body = {
      ssoEnabled: settings.ssoEnabled,
      localLoginEnabled: this.stored['localLoginEnabled'] !== false,
      passwordPolicy: {
        ...policy,
        minLength: settings.passwordMinLength,
        lockoutThreshold: settings.lockAfterFailedAttempts,
        maxAgeDays: settings.passwordMaxAgeDays,
      },
    };
    if (typeof this.stored['sessionIdleTimeoutMinutes'] === 'number')
      body['sessionIdleTimeoutMinutes'] = this.stored['sessionIdleTimeoutMinutes'];
    await this.call({ method: 'PUT', url: this.url('settings'), body });
    return this.get();
  }
}
