import {
  type IdentityProvider,
  IdentityProviderError,
  IdentityProvidersApi,
  parseDomains,
  PROVIDER_MESSAGES,
  type ProviderInput,
  type ProviderProblem,
} from './identity-providers';
import type { HttpCall, HttpSend } from './organisation-http';

type Body = Record<string, unknown>;

/**
 * Identity providers on the CORE-035 endpoints of the auth service. The client secret is sent
 * only when typed (create needs one) and never read; the service answers whether one is stored.
 * New accounts at first sign-in stay off unless the administrator turns them on.
 */
export class HttpIdentityProvidersApi extends IdentityProvidersApi {
  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(id?: string, action?: string): string {
    const base = `${this.apiBaseUrl}v1/identity/providers`;
    if (!id) return base;
    const path = `${base}/${encodeURIComponent(id)}`;
    return action ? `${path}/${action}` : path;
  }

  private async call(call: HttpCall, refused: ProviderProblem = 'invalid'): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    const code = String((reply.body as Body | null)?.['code'] ?? '');
    const problem: ProviderProblem =
      reply.status === 403
        ? 'denied'
        : reply.status === 404
          ? 'not-found'
          : reply.status === 503
            ? 'unavailable'
            : reply.status === 422
              ? code === 'IDENTITY-PROVIDER-NOT-TESTED'
                ? 'not-tested'
                : refused
              : 'unavailable';
    if (reply.status >= 500 && reply.status !== 503)
      throw new Error(`Auth service answered ${reply.status} for ${call.method} ${call.url}`);
    throw new IdentityProviderError(problem, PROVIDER_MESSAGES[problem]);
  }

  async list(): Promise<IdentityProvider[]> {
    const body = await this.call({ method: 'GET', url: this.url() });
    return Array.isArray(body) ? (body as Body[]).map(provider) : [];
  }

  async add(input: ProviderInput): Promise<IdentityProvider> {
    return provider(
      (await this.call({ method: 'POST', url: this.url(), body: request(input) })) as Body,
    );
  }

  async update(id: string, input: ProviderInput): Promise<IdentityProvider> {
    return provider(
      (await this.call(
        { method: 'PUT', url: this.url(id), body: request(input) },
        // Invalid details and the sign-in rule (the change would disable the last way in) share 422.
        'refused',
      )) as Body,
    );
  }

  async test(id: string): Promise<IdentityProvider> {
    return provider(
      (await this.call({ method: 'POST', url: this.url(id, 'test') }, 'test-failed')) as Body,
    );
  }

  async enable(id: string): Promise<IdentityProvider> {
    return provider(
      (await this.call({ method: 'POST', url: this.url(id, 'enable') }, 'not-tested')) as Body,
    );
  }

  async disable(id: string): Promise<IdentityProvider> {
    return provider(
      (await this.call({ method: 'POST', url: this.url(id, 'disable') }, 'last-sign-in')) as Body,
    );
  }

  async remove(id: string): Promise<void> {
    await this.call({ method: 'DELETE', url: this.url(id) }, 'last-sign-in');
  }
}

function request(input: ProviderInput): Body {
  const body: Body = {
    displayName: input.displayName.trim(),
    type: input.type,
    issuer: input.issuer.trim(),
    clientId: input.clientId.trim(),
    allowedDomains: parseDomains(input.allowedDomains),
    autoCreateUsers: input.autoCreateUsers,
  };
  if (input.clientSecret) body['clientSecret'] = input.clientSecret;
  return body;
}

function provider(body: Body | null): IdentityProvider {
  const value = body ?? {};
  return {
    id: String(value['id'] ?? ''),
    displayName: String(value['displayName'] ?? ''),
    type: value['type'] === 'SAML' ? 'SAML' : 'OIDC',
    issuer: String(value['issuer'] ?? ''),
    clientId: String(value['clientId'] ?? ''),
    secretStored: value['clientSecretSet'] === true,
    allowedDomains: Array.isArray(value['allowedDomains'])
      ? (value['allowedDomains'] as unknown[]).map(String)
      : [],
    autoCreateUsers: value['autoCreateUsers'] === true,
    enabled: value['enabled'] === true,
    tested: value['tested'] === true,
  };
}
