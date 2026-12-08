import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';
import {
  type BedInput,
  type BedState,
  type Department,
  OrganisationStructureApi,
  type RoomInput,
  type WardInput,
  type WardNode,
} from '@arkaa/core';

const selectId = (n: WardNode) => n.ward.id;

/**
 * Organisation domain store for TEN-S04 (frontend standard §4): the facility's
 * ward tree as entities keyed by ward id, its departments, and intent methods.
 * Every change reloads the tree so room and bed counts stay server-computed.
 */
export const WardsStore = signalStore(
  withEntities<WardNode>(),
  withState<{ facilityId: string; departments: Department[] }>({
    facilityId: '',
    departments: [],
  }),
  withMethods((store, api = inject(OrganisationStructureApi)) => {
    const load = async (facilityId = store.facilityId()) => {
      const [tree, departments] = await Promise.all([
        api.wardTree(facilityId),
        api.departments(facilityId),
      ]);
      patchState(store, { facilityId, departments }, setAllEntities(tree, { selectId }));
    };
    const then = async <T>(change: Promise<T>) => {
      const result = await change;
      await load();
      return result;
    };
    return {
      load,
      saveWard: (id: string | null, input: WardInput) =>
        then(id ? api.updateWard(id, input) : api.addWard(store.facilityId(), input)),
      saveRoom: (id: string | null, wardId: string, input: RoomInput) =>
        then(id ? api.updateRoom(id, input) : api.addRoom(wardId, input)),
      saveBed: (id: string | null, wardId: string, input: BedInput) =>
        then(id ? api.updateBed(id, input) : api.addBed(wardId, input)),
      setBedState: (bedId: string, state: BedState, reason?: string) =>
        then(api.setBedState(bedId, state, reason)),
    };
  }),
);
