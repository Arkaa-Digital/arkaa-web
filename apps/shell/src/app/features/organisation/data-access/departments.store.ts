import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, upsertEntity, withEntities } from '@ngrx/signals/entities';
import {
  type CostCentre,
  type Department,
  type DepartmentInput,
  OrganisationStructureApi,
} from '@arkaa/core';

/**
 * Organisation domain store for TEN-S03 (frontend standard §4): the facility's
 * departments as entities, its cost centres, and intent methods.
 */
export const DepartmentsStore = signalStore(
  withEntities<Department>(),
  withState<{ facilityId: string; centres: CostCentre[] }>({ facilityId: '', centres: [] }),
  withComputed(({ centres }) => ({
    /** Cost-centre label by id, for display without template method calls. */
    centreLabels: computed(
      () =>
        Object.fromEntries(centres().map((c) => [c.id, `${c.code} ${c.name}`])) as Record<
          string,
          string
        >,
    ),
  })),
  withMethods((store, api = inject(OrganisationStructureApi)) => ({
    async load(facilityId: string): Promise<void> {
      const [departments, centres] = await Promise.all([
        api.departments(facilityId),
        api.costCentres(facilityId),
      ]);
      patchState(store, { facilityId, centres }, setAllEntities(departments));
    },
    async add(input: DepartmentInput): Promise<Department> {
      const saved = await api.addDepartment(store.facilityId(), input);
      patchState(store, upsertEntity(saved));
      return saved;
    },
    async update(id: string, input: DepartmentInput): Promise<Department> {
      const saved = await api.updateDepartment(id, input);
      patchState(store, upsertEntity(saved));
      return saved;
    },
  })),
);
