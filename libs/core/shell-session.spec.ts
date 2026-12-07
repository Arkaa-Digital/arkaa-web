import { Injector, runInInjectionContext } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { type SessionInfo, SessionApi, type UserClaims } from './session';
import { ShellSession } from './shell-session';

const INFO: SessionInfo = {
  facilities: [{ id: 'F1', name: 'Main hospital' }],
  permissions: ['TEN.ORG.VIEW'],
  licences: ['CORE'],
};

/** Synthetic token payload and session lookup; no real identity provider. */
function session(payload: object = { sub: 'u-1', tenant_id: 't-1', preferred_username: 'demo' }) {
  const oidc = {
    getPayloadFromAccessToken: vi.fn(() => of(payload)),
    logoff: vi.fn(() => of(null)),
  };
  const load = vi.fn((_claims: UserClaims) => of(INFO));
  const injector = Injector.create({
    providers: [
      { provide: OidcSecurityService, useValue: oidc },
      { provide: SessionApi, useValue: { load } },
    ],
  });
  return { shell: runInInjectionContext(injector, () => new ShellSession()), oidc, load };
}

describe('ShellSession', () => {
  it('is not ready and grants nothing before start', () => {
    const { shell } = session();
    expect(shell.ready()).toBe(false);
    expect(shell.permissions()).toEqual([]);
    expect(shell.licences()).toEqual([]);
  });

  it('loads the user, permissions, licences and facilities once', async () => {
    const { shell, oidc, load } = session();
    await shell.start();
    await shell.start();
    expect(shell.user()).toEqual({ userId: 'u-1', username: 'demo', tenantId: 't-1', roles: [] });
    expect(shell.permissions()).toEqual(['TEN.ORG.VIEW']);
    expect(shell.licences()).toEqual(['CORE']);
    expect(shell.facilities.current()).toEqual({ id: 'F1', name: 'Main hospital' });
    expect(shell.ready()).toBe(true);
    expect(oidc.getPayloadFromAccessToken).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('stays signed out when the token has no tenant', async () => {
    const { shell } = session({ sub: 'u-1' });
    await expect(shell.start()).rejects.toThrow('Token has no tenant_id claim');
    expect(shell.ready()).toBe(false);
  });

  it('signs out through the identity provider', () => {
    const { shell, oidc } = session();
    shell.signOut();
    expect(oidc.logoff).toHaveBeenCalled();
  });
});
