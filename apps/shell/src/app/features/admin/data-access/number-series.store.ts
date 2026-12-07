import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { setAllEntities, upsertEntity, withEntities } from '@ngrx/signals/entities';
import { type NewNumberSeries, type NumberSeries, NumberSeriesApi } from '@arkaa/core';

const selectId = (s: NumberSeries) => s.code;

/**
 * Admin domain store for number series (frontend standard §4): entities keyed by
 * series code, read-only signals out, intent methods in. Provided at the route.
 */
export const NumberSeriesStore = signalStore(
  withEntities<NumberSeries>(),
  withState({ loading: false }),
  withComputed(({ entities }) => ({
    series: computed(() => [...entities()].sort((a, b) => a.code.localeCompare(b.code))),
  })),
  withMethods((store, api = inject(NumberSeriesApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true });
      try {
        patchState(store, setAllEntities(await api.list(), { selectId }));
      } finally {
        patchState(store, { loading: false });
      }
    },
    async create(series: NewNumberSeries): Promise<NumberSeries> {
      const saved = await api.create(series);
      patchState(store, upsertEntity(saved, { selectId }));
      return saved;
    },
    async changePattern(code: string, pattern: string): Promise<NumberSeries> {
      const saved = await api.changePattern(code, pattern);
      patchState(store, upsertEntity(saved, { selectId }));
      return saved;
    },
  })),
);
