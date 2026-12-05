import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import type { Page } from '@playwright/test';

/** Test double for the Keycloak arkaa-dev realm: discovery, authorize, token (PKCE checked) and JWKS. */
export const ISSUER = 'http://localhost:8080/realms/arkaa-dev';
export const TENANT = '00000000-0000-4000-8000-000000000001';
const OIDC = `${ISSUER}/protocol/openid-connect`;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const b64url = (data: Buffer | string) => Buffer.from(data).toString('base64url');

function jwt(claims: Record<string, unknown>) {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test' }));
  const body = b64url(JSON.stringify(claims));
  return `${head}.${body}.${b64url(sign('sha256', Buffer.from(`${head}.${body}`), privateKey))}`;
}

export interface AuthorizeRequest {
  params: URLSearchParams;
  verifierMatched?: boolean;
}

export async function mockKeycloak(page: Page, role: string): Promise<AuthorizeRequest[]> {
  const requests: AuthorizeRequest[] = [];
  await page.route(`${ISSUER}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/.well-known/openid-configuration')) {
      return route.fulfill({
        headers: cors,
        json: {
          issuer: ISSUER,
          authorization_endpoint: `${OIDC}/auth`,
          token_endpoint: `${OIDC}/token`,
          jwks_uri: `${OIDC}/certs`,
          end_session_endpoint: `${OIDC}/logout`,
          userinfo_endpoint: `${OIDC}/userinfo`,
        },
      });
    }
    if (url.pathname.endsWith('/certs')) {
      const jwk = publicKey.export({ format: 'jwk' });
      return route.fulfill({
        headers: cors,
        json: { keys: [{ ...jwk, kid: 'test', alg: 'RS256', use: 'sig' }] },
      });
    }
    if (url.pathname.endsWith('/auth')) {
      requests.push({ params: url.searchParams });
      const back = new URL(url.searchParams.get('redirect_uri') ?? '');
      back.searchParams.set('code', 'code-1');
      back.searchParams.set('state', url.searchParams.get('state') ?? '');
      return route.fulfill({ status: 302, headers: { location: back.toString() } });
    }
    if (url.pathname.endsWith('/token')) {
      const form = new URLSearchParams(route.request().postData() ?? '');
      const authorize = requests.at(-1);
      const challenge = createHash('sha256')
        .update(form.get('code_verifier') ?? '')
        .digest('base64url');
      if (!authorize || challenge !== authorize.params.get('code_challenge')) {
        return route.fulfill({ status: 400, headers: cors, json: { error: 'invalid_grant' } });
      }
      authorize.verifierMatched = true;
      const now = Math.floor(Date.now() / 1000);
      const common = {
        iss: ISSUER,
        sub: `user-${role}`,
        iat: now,
        exp: now + 300,
        azp: 'arkaa-web',
      };
      return route.fulfill({
        headers: cors,
        json: {
          token_type: 'Bearer',
          expires_in: 300,
          refresh_token: randomUUID(),
          access_token: jwt({
            ...common,
            aud: 'account',
            tenant_id: TENANT,
            preferred_username: role,
            realm_access: { roles: [role] },
          }),
          id_token: jwt({
            ...common,
            aud: 'arkaa-web',
            nonce: authorize.params.get('nonce'),
            preferred_username: role,
          }),
        },
      });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  return requests;
}
