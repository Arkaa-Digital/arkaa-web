import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryRoleApi, RoleApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { RolesStore } from './roles.store';

/** Synthetic data only. */
function store() {
  const api = new InMemoryRoleApi();
  const injector = Injector.create({
    providers: [{ provide: RoleApi, useValue: api }, RolesStore],
  });
  return { api, store: runInInjectionContext(injector, () => injector.get(RolesStore)) };
}

describe('RolesStore', () => {
  it('loads roles and a catalogue without platform permissions (BR-IAM-02)', async () => {
    const { api, store: s } = store();
    await s.load();
    expect(s.roles().length).toBe((await api.list()).length);
    expect(s.catalogue().length).toBeGreaterThan(0);
    expect(s.catalogue().some((entry) => entry.module === 'SA')).toBe(false);
  });

  it('adds a clone to the role list', async () => {
    const { store: s } = store();
    await s.load();
    const before = s.roles().length;
    const copy = await s.clone('FRONT_DESK', { code: 'FRONT_DESK_NIGHT', name: 'Night desk' });
    expect(s.roles().length).toBe(before + 1);
    expect(s.roles().some((role) => role.code === copy.code)).toBe(true);
    const saved = await s.setPermissions(
      copy.code,
      [...copy.permissions, 'BIL.INVOICE.VIEW'],
      false,
    );
    expect(saved.permissions).toContain('BIL.INVOICE.VIEW');
  });
});
