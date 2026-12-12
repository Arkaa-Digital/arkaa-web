import { Injector, runInInjectionContext } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { type SessionInfo, SessionApi } from './session';
import { FACILITY_SELECTION, ShellSession } from './shell-session';

const INFO: SessionInfo = {
  facilities: [{ id: 'F1', name: 'Main hospital' }],
  permissions: ['TEN.ORG.VIEW'],
  licences: ['CORE'],
};

/** Synthetic token payload and session lookup; no real identity provider. */
function session(
  payload: object = { sub: 'u-1', tenant_id: 't-1', preferred_username: 'demo' },
  selection: { select: (id: string) => Promise<unknown> } | null = null,
  facilities: SessionInfo['facilities'] = INFO.facilities,
) {
  const oidc = {
    getPayloadFromAccessToken: vi.fn(() => of(payload)),
    logoff: vi.fn(() => of(null)),
  };
  const load = vi.fn(() => of({ ...INFO, facilities }));
  const injector = Injector.create({
    providers: [
      { provide: OidcSecurityService, useValue: oidc },
      { provide: SessionApi, useValue: { load } },
      { provide: FACILITY_SELECTION, useValue: selection },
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

  it('takes permissions from the signed facility selection on the auth service', async () => {
    const select = vi.fn(async (id: string) => ({
      facilityToken: `signed-${id}`,
      permissions: ['CFG.SETTINGS.VIEW'],
    }));
    const { shell } = session(undefined, { select });
    await shell.start();
    expect(select).toHaveBeenCalledWith('F1');
    expect(shell.facilityToken()).toBe('signed-F1');
    expect(shell.permissions()).toEqual(['CFG.SETTINGS.VIEW']);
  });

  it('applies only the latest of overlapping facility switches', async () => {
    const pending: Record<string, (grant: string[]) => void> = {};
    const select = vi.fn(
      (id: string) =>
        new Promise((resolve) => {
          pending[id] = (permissions) => resolve({ facilityToken: `signed-${id}`, permissions });
        }),
    );
    const { shell } = session(undefined, { select }, [
      { id: 'F1', name: 'Main hospital' },
      { id: 'F2', name: 'City clinic' },
    ]);
    await shell.start();
    const first = shell.selectFacility('F1');
    const second = shell.selectFacility('F2');
    pending['F2']?.(['CFG.SETTINGS.VIEW']);
    await second;
    pending['F1']?.(['TEN.ORG.VIEW']);
    await first;
    expect(shell.facilities.current()?.id).toBe('F2');
    expect(shell.facilityToken()).toBe('signed-F2');
    expect(shell.permissions()).toEqual(['CFG.SETTINGS.VIEW']);
  });

  it('grants nothing in a live session until a facility choice is signed', async () => {
    const select = vi.fn(async (id: string) => ({
      facilityToken: `signed-${id}`,
      permissions: ['CFG.SETTINGS.VIEW'],
    }));
    const { shell } = session(undefined, { select }, [
      { id: 'F1', name: 'Main hospital' },
      { id: 'F2', name: 'City clinic' },
    ]);
    expect(shell.permissions()).toEqual([]);
    await shell.start();
    expect(select).not.toHaveBeenCalled();
    expect(shell.permissions()).toEqual([]);
    await shell.selectFacility('F2');
    expect(shell.permissions()).toEqual(['CFG.SETTINGS.VIEW']);
  });

  it('grants nothing while a facility selection is refused', async () => {
    const select = vi.fn(async () => {
      throw new Error('not-assigned');
    });
    const { shell } = session(undefined, { select });
    await expect(shell.start()).rejects.toThrow('not-assigned');
    expect(shell.facilityToken()).toBeNull();
    expect(shell.permissions()).toEqual([]);
  });

  it('keeps the session permissions without the auth service', async () => {
    const { shell } = session();
    await shell.start();
    await shell.selectFacility('F1');
    expect(shell.facilityToken()).toBeNull();
    expect(shell.permissions()).toEqual(['TEN.ORG.VIEW']);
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
