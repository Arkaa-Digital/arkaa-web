import { inject } from '@angular/core';
import { patchState, signalStore, withMethods } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';
import { PatientDirectoryApi, type PatientRegistration, type PatientSummary } from '@arkaa/core';

/**
 * Patient domain store for the Patients screens (frontend standard §4): listable patients as
 * entities, newest registration first as the port returns them.
 */
export const PatientDirectoryStore = signalStore(
  withEntities<PatientSummary>(),
  withMethods((store, api = inject(PatientDirectoryApi)) => {
    const load = async () => {
      patchState(store, setAllEntities(await api.list()));
    };
    return {
      load,
      async register(input: PatientRegistration): Promise<PatientSummary> {
        const created = await api.register(input);
        await load();
        return created;
      },
    };
  }),
);
