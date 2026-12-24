import { describe, expect, it } from 'vitest';
import type { ProviderInput } from './identity-providers';
import { HttpIdentityProvidersApi } from './identity-providers-http';
import type { HttpCall, HttpReply } from './organisation-http';

const STORED = {
  id: 'p1',
  displayName: 'City Care staff account',
  type: 'OIDC',
  issuer: 'https://login.citycare.example',
  clientId: 'arkaa-hms',
  clientSecretSet: true,
  allowedDomains: ['citycare.example'],
  autoCreateUsers: false,
  enabled: true,
  tested: true,
  defaultRole: null,
};

const INPUT: ProviderInput = {
  displayName: ' Partner clinics ',
  type: 'SAML',
  issuer: 'https://idp.partners.example/metadata',
  clientId: 'arkaa-hms',
  clientSecret: '',
  allowedDomains: 'partners.example, b.example',
  autoCreateUsers: false,
};

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpIdentityProvidersApi(send, '/api/') };
}

describe('HttpIdentityProvidersApi', () => {
  it('lists providers with whether a secret is stored, never the secret', async () => {
    const { api, calls } = fake([{ status: 200, body: [STORED, { id: 'p2', type: 'SAML' }] }]);
    const [first, second] = await api.list();
    expect(calls[0]).toEqual({ method: 'GET', url: '/api/v1/identity/providers' });
    expect(first).toEqual({
      id: 'p1',
      displayName: 'City Care staff account',
      type: 'OIDC',
      issuer: 'https://login.citycare.example',
      clientId: 'arkaa-hms',
      secretStored: true,
      allowedDomains: ['citycare.example'],
      autoCreateUsers: false,
      enabled: true,
      tested: true,
    });
    expect(second).toMatchObject({ type: 'SAML', secretStored: false, allowedDomains: [] });
    const empty = fake([{ status: 200, body: null }]);
    expect(await empty.api.list()).toEqual([]);
  });

  it('sends the secret only when typed and leaves it out otherwise', async () => {
    const { api, calls } = fake([
      { status: 201, body: STORED },
      { status: 200, body: STORED },
    ]);
    await api.add({ ...INPUT, clientSecret: 'typed-secret' });
    await api.update('p1', INPUT);
    expect(calls[0]).toEqual({
      method: 'POST',
      url: '/api/v1/identity/providers',
      body: {
        displayName: 'Partner clinics',
        type: 'SAML',
        issuer: 'https://idp.partners.example/metadata',
        clientId: 'arkaa-hms',
        allowedDomains: ['partners.example', 'b.example'],
        autoCreateUsers: false,
        clientSecret: 'typed-secret',
      },
    });
    expect(calls[1]!.method).toBe('PUT');
    expect(calls[1]!.url).toBe('/api/v1/identity/providers/p1');
    expect(calls[1]!.body).not.toHaveProperty('clientSecret');
  });

  it('calls test, enable, disable and delete on the provider', async () => {
    const { api, calls } = fake([
      { status: 200, body: STORED },
      { status: 200, body: STORED },
      { status: 200, body: { ...STORED, enabled: false } },
      { status: 204, body: null },
    ]);
    await api.test('p1');
    await api.enable('p1');
    expect((await api.disable('p1')).enabled).toBe(false);
    await api.remove('p 1');
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST /api/v1/identity/providers/p1/test',
      'POST /api/v1/identity/providers/p1/enable',
      'POST /api/v1/identity/providers/p1/disable',
      'DELETE /api/v1/identity/providers/p%201',
    ]);
  });

  it('explains each refusal in plain words', async () => {
    const { api } = fake([
      { status: 422, body: { code: 'IDENTITY-PROVIDER-REFUSED' } },
      { status: 422, body: { code: 'IDENTITY-PROVIDER-NOT-TESTED' } },
      { status: 422, body: { code: 'IDENTITY-PROVIDER-REFUSED' } },
      { status: 422, body: { code: 'IDENTITY-PROVIDER-REFUSED' } },
      { status: 422, body: null },
      { status: 422, body: {} },
      { status: 403, body: {} },
      { status: 404, body: {} },
      { status: 503, body: {} },
    ]);
    await expect(api.test('p1')).rejects.toMatchObject({ problem: 'test-failed' });
    await expect(api.enable('p1')).rejects.toMatchObject({ problem: 'not-tested' });
    await expect(api.disable('p1')).rejects.toMatchObject({ problem: 'last-sign-in' });
    await expect(api.remove('p1')).rejects.toMatchObject({ problem: 'last-sign-in' });
    await expect(api.add(INPUT)).rejects.toMatchObject({ problem: 'invalid' });
    await expect(api.update('p1', INPUT)).rejects.toMatchObject({ problem: 'refused' });
    await expect(api.list()).rejects.toMatchObject({ problem: 'denied' });
    await expect(api.enable('p1')).rejects.toMatchObject({ problem: 'not-found' });
    await expect(api.list()).rejects.toMatchObject({ problem: 'unavailable' });
  });

  it('reports an unexpected answer as an error', async () => {
    const { api } = fake([
      { status: 500, body: {} },
      { status: 409, body: {} },
    ]);
    await expect(api.list()).rejects.toThrow('Auth service answered 500');
    await expect(api.list()).rejects.toMatchObject({ problem: 'unavailable' });
  });
});
