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
 */
export const FacilitiesStore = signalStore(
  withEntities<FacilityRecord>(),
  withState<{ profile: TenantProfile | null }>({ profile: null }),
  withMethods((store, api = inject(OrganisationApi)) => ({
    async load(): Promise<void> {
      const [profile, facilities] = await Promise.all([api.profile(), api.facilities()]);
      patchState(store, { profile }, setAllEntities(facilities));
    },
    async saveProfile(input: ProfileInput): Promise<TenantProfile> {
      const profile = await api.updateProfile(input);
      patchState(store, { profile });
      return profile;
    },
    async addFacility(input: NewFacility): Promise<FacilityRecord> {
      const saved = await api.addFacility(input);
      patchState(store, upsertEntity(saved));
      return saved;
    },
    async updateFacility(id: string, input: NewFacility): Promise<FacilityRecord> {
      const saved = await api.updateFacility(id, input);
      patchState(store, upsertEntity(saved));
      return saved;
    },
    async deactivate(id: string, from: string): Promise<FacilityRecord> {
      const saved = await api.deactivateFacility(id, from);
      patchState(store, upsertEntity(saved));
      return saved;
    },
  })),
);
