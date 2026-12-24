import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';
import { type RunDetail, RunMonitorApi, type RunStatus, type RunSummary } from '@arkaa/core';

/**
 * Workflow domain store for HUB-S03 (frontend standard §4): run summaries as
 * entities in API order, the opened run's detail, and intent methods.
 */
export const RunMonitorStore = signalStore(
  withEntities<RunSummary>(),
  withState<{ status: RunStatus | ''; selected: RunDetail | null }>({
    status: '',
    selected: null,
  }),
  withMethods((store, api = inject(RunMonitorApi)) => {
    const load = async () => {
      const status = store.status();
      patchState(store, setAllEntities(await api.runs(status ? { status } : {})));
    };
    const settle = (run: RunDetail) => {
      patchState(store, { selected: run });
      return load().then(() => run);
    };
    return {
      /** Whether the service can cancel a run; the Cancel run action is hidden otherwise. */
      canCancel: () => api.canCancel,
      load,
      async filter(status: RunStatus | ''): Promise<void> {
        patchState(store, { status });
        await load();
      },
      async open(id: string): Promise<RunDetail> {
        const run = await api.run(id);
        patchState(store, { selected: run });
        return run;
      },
      retry: async (id: string) => settle(await api.retry(id)),
      cancel: async (id: string) => settle(await api.cancel(id)),
    };
  }),
);
