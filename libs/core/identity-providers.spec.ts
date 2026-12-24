import { describe, expect, it } from 'vitest';
import {
  IdentityProviderError,
  InMemoryIdentityProvidersApi,
  parseDomains,
  providerInput,
  type ProviderInput,
  validateProvider,
} from './identity-providers';

const INPUT: ProviderInput = {
  displayName: 'Partner clinics',
  type: 'SAML',
  issuer: 'https://idp.partners.example/metadata',
  clientId: 'arkaa-hms',
  clientSecret: 'fixture-secret',
  allowedDomains: 'partners.example',
  autoCreateUsers: false,
};

describe('validateProvider', () => {
  it('accepts a complete provider and splits the domains', () => {
    expect(validateProvider(INPUT, false)).toEqual({});
    expect(parseDomains(' A.example, ,b.example ')).toEqual(['a.example', 'b.example']);
  });

  it('needs every field, a secure address and a secret when none is stored', () => {
    const empty = { ...providerInput(null), issuer: 'http://x.example' };
    expect(validateProvider(empty, false)).toEqual({
      displayName: 'Enter the name staff will see',
      issuer: 'Enter a secure address that starts with https://',
      clientId: 'Enter the client or entity ID',
      clientSecret: 'Enter the client secret',
      allowedDomains: 'Enter at least one email domain',
    });
    expect(validateProvider({ ...INPUT, clientSecret: '' }, true)).toEqual({});
  });

  it('refuses long values, too many domains and malformed domains', () => {
    const errors = validateProvider(
      {
        ...INPUT,
        displayName: 'x'.repeat(81),
        clientId: 'c'.repeat(201),
        clientSecret: 's'.repeat(501),
        allowedDomains: Array.from({ length: 21 }, (_, i) => `d${i}.example`).join(','),
      },
      false,
    );
    expect(errors).toEqual({
      displayName: 'Use up to 80 characters',
      clientId: 'Use up to 200 characters',
      clientSecret: 'Use up to 500 characters',
      allowedDomains: 'Enter up to 20 domains',
    });
    expect(validateProvider({ ...INPUT, allowedDomains: 'not a domain' }, false)).toEqual({
      allowedDomains: 'Enter domains such as citycare.example, separated by commas',
    });
  });

  it('fills the form from a stored provider without its secret', () => {
    const form = providerInput({
      id: 'p',
      displayName: 'City Care',
      type: 'OIDC',
      issuer: 'https://login.citycare.example',
      clientId: 'arkaa',
      secretStored: true,
      allowedDomains: ['a.example', 'b.example'],
      autoCreateUsers: false,
      enabled: true,
      tested: true,
    });
    expect(form).toMatchObject({ clientSecret: '', allowedDomains: 'a.example, b.example' });
  });
});

describe('InMemoryIdentityProvidersApi', () => {
  it('adds a provider disabled and untested, then tests and enables it', async () => {
    const api = new InMemoryIdentityProvidersApi();
    const added = await api.add({ ...INPUT, displayName: 'New clinic' });
    expect(added).toMatchObject({ enabled: false, tested: false, secretStored: true });
    await expect(api.enable(added.id)).rejects.toMatchObject({ problem: 'not-tested' });
    expect((await api.test(added.id)).tested).toBe(true);
    expect((await api.enable(added.id)).enabled).toBe(true);
    expect(JSON.stringify(await api.list())).not.toContain('fixture-secret');
  });

  it('records a failed test and keeps the provider off', async () => {
    const api = new InMemoryIdentityProvidersApi();
    const added = await api.add({ ...INPUT, issuer: 'https://idp.down.invalid/metadata' });
    await expect(api.test(added.id)).rejects.toBeInstanceOf(IdentityProviderError);
    expect((await api.list()).find((p) => p.id === added.id)?.tested).toBe(false);
  });

  it('clears the test and disables the provider when its issuer, client or secret changes', async () => {
    const api = new InMemoryIdentityProvidersApi();
    const [stored] = await api.list();
    const renamed = await api.update(stored!.id, {
      ...providerInput(stored!),
      displayName: 'City Care staff',
    });
    expect(renamed).toMatchObject({ enabled: true, tested: true });
    const moved = await api.update(stored!.id, {
      ...providerInput(stored!),
      clientSecret: 'replaced',
    });
    expect(moved).toMatchObject({ enabled: false, tested: false });
  });

  it('refuses a change that leaves no way to sign in', async () => {
    const api = Object.assign(new InMemoryIdentityProvidersApi(), {
      switches: { passwordSignIn: () => false, ssoEnabled: () => true },
    });
    await expect(api.disable('idp-citycare')).rejects.toMatchObject({ problem: 'last-sign-in' });
    await expect(api.remove('idp-citycare')).rejects.toMatchObject({ problem: 'last-sign-in' });
    await api.remove('idp-partners');
    expect((await api.list()).map((p) => p.id)).toEqual(['idp-citycare']);
    expect(api.enabledCount()).toBe(1);
  });

  it('answers not found and refuses invalid details', async () => {
    const api = new InMemoryIdentityProvidersApi();
    await expect(api.disable('missing')).rejects.toMatchObject({ problem: 'not-found' });
    await expect(api.add({ ...INPUT, clientSecret: '' })).rejects.toMatchObject({
      problem: 'invalid',
    });
    await api.disable('idp-citycare');
    expect(api.enabledCount()).toBe(0);
  });
});
