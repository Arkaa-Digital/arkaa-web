import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryNumberSeriesApi, NumberSeriesApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { NumberSeriesStore } from './number-series.store';

/** Synthetic data only. */
function storeWith(api = new InMemoryNumberSeriesApi()) {
  const injector = Injector.create({
    providers: [{ provide: NumberSeriesApi, useValue: api }, NumberSeriesStore],
  });
  return { api, store: runInInjectionContext(injector, () => injector.get(NumberSeriesStore)) };
}

describe('NumberSeriesStore', () => {
  it('loads the series as entities keyed by code, sorted by code', async () => {
    const { api, store } = storeWith();
    await store.load();
    const codes = store.series().map((s) => s.code);
    expect(codes).toEqual([...codes].sort((a, b) => a.localeCompare(b)));
    expect(codes.length).toBe((await api.list()).length);
    expect(store.loading()).toBe(false);
  });

  it('adds a created series without a reload and replaces a changed one in place', async () => {
    const { store } = storeWith();
    await store.load();
    const before = store.series().length;
    await store.create({
      code: 'ZZTEST',
      module: 'OPD',
      pattern: 'ZZ{SEQ:4}',
      scope: 'TENANT',
      resetRule: 'NEVER',
      gapFree: false,
      gstInvoice: false,
    });
    expect(store.series().length).toBe(before + 1);
    await store.changePattern('ZZTEST', 'ZZ{YYYY}{SEQ:4}');
    expect(store.series().length).toBe(before + 1);
    expect(store.entityMap()['ZZTEST']?.pattern).toBe('ZZ{YYYY}{SEQ:4}');
  });
});
