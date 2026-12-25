import { Injectable } from '@angular/core';

/**
 * Single sign-on providers of the tenant (CORE-035, /api/v1/identity/providers). A client secret
 * is write-only: it is sent when set or replaced and never read back; only whether one is stored.
 */
export type ProviderType = 'OIDC' | 'SAML';

export const PROVIDER_TYPES: { code: ProviderType; label: string }[] = [
  { code: 'OIDC', label: 'OpenID Connect' },
  { code: 'SAML', label: 'SAML' },
];

export interface IdentityProvider {
  id: string;
  displayName: string;
  type: ProviderType;
  issuer: string;
  clientId: string;
  secretStored: boolean;
  allowedDomains: string[];
  /** Off by default; even when on, a new account gets no facility or role. */
  autoCreateUsers: boolean;
  enabled: boolean;
  /** The last connection test passed; cleared when the type, issuer, client or secret changes. */
  tested: boolean;
}

export interface ProviderInput {
  displayName: string;
  type: ProviderType;
  issuer: string;
  clientId: string;
  /** Empty keeps the stored secret; never pre-filled. */
  clientSecret: string;
  /** Comma-separated as typed. */
  allowedDomains: string;
  autoCreateUsers: boolean;
}

export type ProviderField = keyof ProviderInput;
export type ProviderErrors = Partial<Record<ProviderField, string>>;

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** "a.example, b.example" as a list of lower-case domains, blanks dropped. */
export function parseDomains(text: string): string[] {
  return text
    .split(',')
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain.length > 0);
}

/**
 * Plain-language checks before a save. A new provider needs a secret (the service keeps one per
 * provider); an existing one keeps its stored secret when the field is left empty.
 */
export function validateProvider(input: ProviderInput, existing: boolean): ProviderErrors {
  const errors: ProviderErrors = {};
  const name = input.displayName.trim();
  if (!name) errors.displayName = 'Enter the name staff will see';
  else if (name.length > 80) errors.displayName = 'Use up to 80 characters';
  const issuer = input.issuer.trim();
  if (!issuer) errors.issuer = 'Enter the metadata address';
  else if (issuer.length > 500 || !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(issuer))
    errors.issuer = 'Enter a secure address that starts with https://';
  const client = input.clientId.trim();
  if (!client) errors.clientId = 'Enter the client or entity ID';
  else if (client.length > 200) errors.clientId = 'Use up to 200 characters';
  if (!existing && !input.clientSecret) errors.clientSecret = 'Enter the client secret';
  else if (input.clientSecret.length > 500) errors.clientSecret = 'Use up to 500 characters';
  const domains = parseDomains(input.allowedDomains);
  if (!domains.length) errors.allowedDomains = 'Enter at least one email domain';
  else if (domains.length > 20) errors.allowedDomains = 'Enter up to 20 domains';
  else if (domains.some((domain) => !DOMAIN.test(domain)))
    errors.allowedDomains = 'Enter domains such as citycare.example, separated by commas';
  return errors;
}

/** The form values of a stored provider; the secret is never filled in. */
export function providerInput(provider: IdentityProvider | null): ProviderInput {
  return {
    displayName: provider?.displayName ?? '',
    type: provider?.type ?? 'OIDC',
    issuer: provider?.issuer ?? '',
    clientId: provider?.clientId ?? '',
    clientSecret: '',
    allowedDomains: provider?.allowedDomains.join(', ') ?? '',
    autoCreateUsers: provider?.autoCreateUsers ?? false,
  };
}

/** Why an action on a provider was refused; the message is shown as is. */
export type ProviderProblem =
  | 'denied'
  | 'invalid'
  | 'not-found'
  | 'not-tested'
  | 'test-failed'
  | 'last-sign-in'
  | 'refused'
  | 'unavailable';

export class IdentityProviderError extends Error {
  constructor(
    readonly problem: ProviderProblem,
    message: string,
  ) {
    super(message);
  }
}

export const PROVIDER_MESSAGES: Record<ProviderProblem, string> = {
  denied: 'You do not have permission to change sign-in providers.',
  invalid: 'Check the provider details and try again.',
  'not-found': 'This provider no longer exists. Reload the page.',
  'not-tested': 'Test the provider before enabling it.',
  'test-failed':
    'The issuer address did not answer over HTTPS. Check the address with your IT team, save and test again. The Enable switch stays off until a test passes.',
  'last-sign-in':
    'That change would leave staff without a working way to sign in. Nothing was changed.',
  refused:
    'The provider was not saved. Check its details; a change that would leave staff without a working way to sign in is also refused.',
  unavailable: 'The sign-in service could not be reached. Nothing was changed; try again.',
};

/** Port for the identity providers API (CORE-035). */
export abstract class IdentityProvidersApi {
  abstract list(): Promise<IdentityProvider[]>;
  /** Saves a new provider, disabled and untested. */
  abstract add(input: ProviderInput): Promise<IdentityProvider>;
  /** A changed type, issuer, client or secret clears the test and disables the provider. */
  abstract update(id: string, input: ProviderInput): Promise<IdentityProvider>;
  /** Tests the saved provider; a failed test throws `test-failed`. */
  abstract test(id: string): Promise<IdentityProvider>;
  abstract enable(id: string): Promise<IdentityProvider>;
  abstract disable(id: string): Promise<IdentityProvider>;
  abstract remove(id: string): Promise<void>;
}

/** Whether password sign-in and single sign-on are on, for the in-memory sign-in rule. */
export interface SignInSwitches {
  passwordSignIn(): boolean;
  ssoEnabled(): boolean;
}

const ALWAYS_PASSWORD: SignInSwitches = { passwordSignIn: () => true, ssoEnabled: () => true };

/**
 * Synthetic data only, for screens without the live service. Issuers on `.invalid` fail the
 * connection test. A change that leaves no working way to sign in is refused.
 */
@Injectable()
export class InMemoryIdentityProvidersApi extends IdentityProvidersApi {
  private providers: IdentityProvider[] = [
    {
      id: 'idp-citycare',
      displayName: 'City Care staff account',
      type: 'OIDC',
      issuer: 'https://login.citycare.example',
      clientId: 'arkaa-hms',
      secretStored: true,
      allowedDomains: ['citycare.example'],
      autoCreateUsers: false,
      enabled: true,
      tested: true,
    },
    {
      id: 'idp-partners',
      displayName: 'Partner clinics',
      type: 'SAML',
      issuer: 'https://idp.partners.example/metadata',
      clientId: 'arkaa-hms',
      secretStored: false,
      allowedDomains: ['partners.example'],
      autoCreateUsers: false,
      enabled: false,
      tested: false,
    },
  ];
  private next = 1;

  /** The settings' sign-in switches; set by the screen's wiring, password on by default. */
  switches: SignInSwitches = ALWAYS_PASSWORD;

  /** Enabled providers, for the in-memory settings rule. */
  enabledCount(): number {
    return this.providers.filter((p) => p.enabled).length;
  }

  async list(): Promise<IdentityProvider[]> {
    return structuredClone(this.providers);
  }

  async add(input: ProviderInput): Promise<IdentityProvider> {
    this.check(input, false);
    const provider: IdentityProvider = {
      ...this.fields(input),
      id: `idp-new-${this.next++}`,
      secretStored: true,
      enabled: false,
      tested: false,
    };
    this.providers = [...this.providers, provider];
    return structuredClone(provider);
  }

  async update(id: string, input: ProviderInput): Promise<IdentityProvider> {
    const before = this.find(id);
    this.check(input, true);
    const fields = this.fields(input);
    const changed =
      !!input.clientSecret ||
      fields.type !== before.type ||
      fields.issuer !== before.issuer ||
      fields.clientId !== before.clientId;
    const tested = before.tested && !changed;
    const after = { ...before, ...fields, tested, enabled: before.enabled && tested };
    this.requireSignIn(id, after);
    return this.store(after);
  }

  async test(id: string): Promise<IdentityProvider> {
    const before = this.find(id);
    const working = !new URL(before.issuer).hostname.endsWith('.invalid');
    this.store({ ...before, tested: working });
    if (!working) throw new IdentityProviderError('test-failed', PROVIDER_MESSAGES['test-failed']);
    return this.find(id);
  }

  async enable(id: string): Promise<IdentityProvider> {
    const before = this.find(id);
    if (!before.tested)
      throw new IdentityProviderError('not-tested', PROVIDER_MESSAGES['not-tested']);
    return this.store({ ...before, enabled: true });
  }

  async disable(id: string): Promise<IdentityProvider> {
    const after = { ...this.find(id), enabled: false };
    this.requireSignIn(id, after);
    return this.store(after);
  }

  async remove(id: string): Promise<void> {
    this.find(id);
    this.requireSignIn(id, null);
    this.providers = this.providers.filter((p) => p.id !== id);
  }

  private fields(input: ProviderInput) {
    return {
      displayName: input.displayName.trim(),
      type: input.type,
      issuer: input.issuer.trim(),
      clientId: input.clientId.trim(),
      allowedDomains: parseDomains(input.allowedDomains),
      autoCreateUsers: input.autoCreateUsers,
    };
  }

  private check(input: ProviderInput, secretStored: boolean) {
    const first = Object.values(validateProvider(input, secretStored))[0];
    if (first) throw new IdentityProviderError('invalid', first);
  }

  private find(id: string): IdentityProvider {
    const provider = this.providers.find((p) => p.id === id);
    if (!provider) throw new IdentityProviderError('not-found', PROVIDER_MESSAGES['not-found']);
    return structuredClone(provider);
  }

  private store(provider: IdentityProvider): IdentityProvider {
    this.providers = this.providers.map((p) => (p.id === provider.id ? provider : p));
    return structuredClone(provider);
  }

  private requireSignIn(id: string, replacement: IdentityProvider | null) {
    if (this.switches.passwordSignIn()) return;
    const remaining = this.providers
      .map((p) => (p.id === id ? replacement : p))
      .filter((p): p is IdentityProvider => !!p && p.enabled);
    if (!this.switches.ssoEnabled() || remaining.length === 0)
      throw new IdentityProviderError('last-sign-in', PROVIDER_MESSAGES['last-sign-in']);
  }
}
