import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, upsertEntity, withEntities } from '@ngrx/signals/entities';
import {
  type FacilityRecord,
  type NewFacility,
  OrganisationApi,
  type ProfileInput,
  type TenantProfile,
} from '@arkaa/core';

/**
 * Organisation domain store for TEN-S01/S02 (frontend standard §4): the tenant profile, the
 * tenant's facilities as entities, and intent methods. The page edits copies, never this state.
 * A load that overlaps a save is discarded and read again, so a slow first load never hides a save.
 */
export const FacilitiesStore = signalStore(
  withEntities<FacilityRecord>(),
  withState<{ profile: TenantProfile | null }>({ profile: null }),
  withMethods((store, api = inject(OrganisationApi)) => {
    /** Counts saves, before and after each call, so a load that overlaps a save is read again. */
    let writes = 0;
    async function write<T>(call: () => Promise<T>): Promise<T> {
      writes += 1;
      try {
        return await call();
      } finally {
        writes += 1;
      }
    }
    return {
      async load(): Promise<void> {
        for (;;) {
          const started = writes;
          const [profile, facilities] = await Promise.all([api.profile(), api.facilities()]);
          if (started === writes) {
            patchState(store, { profile }, setAllEntities(facilities));
            return;
          }
        }
      },
      async saveProfile(input: ProfileInput): Promise<TenantProfile> {
        const profile = await write(() => api.updateProfile(input));
        patchState(store, { profile });
        return profile;
      },
      async addFacility(input: NewFacility): Promise<FacilityRecord> {
        const saved = await write(() => api.addFacility(input));
        patchState(store, upsertEntity(saved));
        return saved;
      },
      async updateFacility(id: string, input: NewFacility): Promise<FacilityRecord> {
        const saved = await write(() => api.updateFacility(id, input));
        patchState(store, upsertEntity(saved));
        return saved;
      },
      async deactivate(id: string, from: string): Promise<FacilityRecord> {
        const saved = await write(() => api.deactivateFacility(id, from));
        patchState(store, upsertEntity(saved));
        return saved;
      },
    };
  }),
);
