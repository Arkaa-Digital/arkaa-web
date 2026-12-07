import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { type PermissionEntry, RoleApi, type RoleDetail, type RoleSummary } from '@arkaa/core';

/**
 * Admin domain store for IAM-S03 (frontend standard §4): the role list, the tenant permission
 * catalogue (BR-IAM-02: platform permissions never reach it) and intent methods.
 */
export const RolesStore = signalStore(
  withState<{ roles: RoleSummary[]; catalogue: PermissionEntry[] }>({ roles: [], catalogue: [] }),
  withMethods((store, api = inject(RoleApi)) => ({
    async load(): Promise<void> {
      const [roles, catalogue] = await Promise.all([api.list(), api.catalogue()]);
      patchState(store, { roles, catalogue: catalogue.filter((entry) => entry.module !== 'SA') });
    },
    get(code: string): Promise<RoleDetail> {
      return api.get(code);
    },
    async clone(from: string, role: { code: string; name: string }): Promise<RoleDetail> {
      const copy = await api.clone(from, role);
      patchState(store, { roles: await api.list() });
      return copy;
    },
    setPermissions(code: string, permissions: string[], requiresMfa: boolean): Promise<RoleDetail> {
      return api.setPermissions(code, permissions, requiresMfa);
    },
  })),
);
