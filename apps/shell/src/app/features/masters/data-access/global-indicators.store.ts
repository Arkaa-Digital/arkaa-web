import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import {
  GlobalIndicatorApi,
  type IndicatorDetail,
  type IndicatorSummary,
  type NewIndicatorValue,
} from '@arkaa/core';

type Group = { module: string; indicators: IndicatorSummary[] };

/**
 * Masters domain store for MDM-S01/S02 (frontend standard §4): indicators grouped by module, the
 * open indicator, and intent methods; every change replaces the open indicator with the saved one.
 */
export const GlobalIndicatorsStore = signalStore(
  withState<{ groups: Group[]; selected: IndicatorDetail | null }>({ groups: [], selected: null }),
  withMethods((store, api = inject(GlobalIndicatorApi)) => {
    const change = async (action: (indicator: string) => Promise<IndicatorDetail>) => {
      const indicator = store.selected();
      if (!indicator) return;
      patchState(store, { selected: await action(indicator.code) });
    };
    return {
      async search(term: string): Promise<void> {
        patchState(store, { groups: await api.listByModule(term) });
      },
      async open(code: string): Promise<void> {
        patchState(store, { selected: await api.get(code) });
      },
      addValue: (value: NewIndicatorValue) => change((i) => api.addValue(i, value)),
      relabel: (code: string, display: string) => change((i) => api.relabel(i, code, display)),
      reorder: (codes: string[]) => change((i) => api.reorder(i, codes)),
      deactivate: (code: string) => change((i) => api.deactivate(i, code)),
    };
  }),
);
