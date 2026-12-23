import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';
import {
  type ImportPreview,
  PatientDirectoryApi,
  type PatientImportResult,
  type PatientRegistration,
  type PatientSummary,
} from '@arkaa/core';

/**
 * Patient domain store for the Patients screens (frontend standard §4): listable patients as
 * entities, newest registration first as the port returns them.
 */
export const PatientDirectoryStore = signalStore(
  withEntities<PatientSummary>(),
  withState({ registrationFee: null as number | null }),
  withMethods((store, api = inject(PatientDirectoryApi)) => {
    const load = async () => {
      const [patients, registrationFee] = await Promise.all([api.list(), api.registrationFee()]);
      patchState(store, setAllEntities(patients), { registrationFee });
    };
    return {
      load,
      async register(input: PatientRegistration): Promise<PatientSummary> {
        const created = await api.register(input);
        await load();
        return created;
      },
      /** Checks a file for the selected facility; nothing is stored. */
      previewImport(text: string, fileName: string): Promise<ImportPreview> {
        return api.previewImport(text, fileName);
      },
      async importPatients(preview: ImportPreview): Promise<PatientImportResult> {
        const result = await api.importPatients(preview);
        await load();
        return result;
      },
    };
  }),
);
