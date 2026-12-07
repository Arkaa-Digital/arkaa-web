import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryRoleApi, RoleApi } from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { RolesStore } from '../data-access';
import { Roles } from './roles.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends Roles {
  readonly state = { roles: this.roles, grid: this.grid, role: this.role, message: this.message };
  act = {
    open: (code: string) => this.open(code),
    clone: () => this.clone(),
    name: (code: string, name: string) => {
      this.newCode.set(code);
      this.newName.set(name);
    },
  };
}

function screen() {
  const injector = Injector.create({
    providers: [{ provide: RoleApi, useValue: new InMemoryRoleApi() }, RolesStore],
  });
  return runInInjectionContext(injector, () => new Screen());
}

describe('IAM-S03 roles screen on the roles store', () => {
  it('shows the roles and the permission grid from the store', async () => {
    const s = screen();
    await vi.waitFor(() => expect(s.state.roles().length).toBeGreaterThan(0));
    expect(s.state.grid().some((row) => row.module === 'SA')).toBe(false);
  });

  it('clones the open role and lists the copy', async () => {
    const s = screen();
    await vi.waitFor(() => expect(s.state.roles().length).toBeGreaterThan(0));
    await s.act.open('FRONT_DESK');
    s.act.name('FRONT_DESK_NIGHT', 'Night desk');
    await s.act.clone();
    expect(s.state.role()?.code).toBe('FRONT_DESK_NIGHT');
    expect(s.state.roles().some((role) => role.code === 'FRONT_DESK_NIGHT')).toBe(true);
    expect(s.state.message()).toBe('Cloned as FRONT_DESK_NIGHT.');
  });
});
