import { Injector, runInInjectionContext } from '@angular/core';
import { GlobalIndicatorApi, InMemoryGlobalIndicatorApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { GlobalIndicatorsStore } from './global-indicators.store';

/** Synthetic data only. */
function store() {
  const injector = Injector.create({
    providers: [
      { provide: GlobalIndicatorApi, useValue: new InMemoryGlobalIndicatorApi() },
      GlobalIndicatorsStore,
    ],
  });
  return runInInjectionContext(injector, () => injector.get(GlobalIndicatorsStore));
}

describe('GlobalIndicatorsStore', () => {
  it('keeps the indicators matching the search, grouped by module', async () => {
    const s = store();
    await s.search('pay');
    expect(
      s
        .groups()
        .flatMap((g) => g.indicators)
        .map((i) => i.code),
    ).toEqual(['GI:PAYMENT_MODE']);
  });

  it('ignores changes while no indicator is open', async () => {
    const s = store();
    await s.deactivate('MR');
    expect(s.selected()).toBeNull();
  });

  it('replaces the open indicator with the saved one after each change', async () => {
    const s = store();
    await s.open('GI:TITLE');
    await s.addValue({ code: 'DR', display: 'Dr', activeFrom: '2026-12-01', mapping: null });
    expect(s.selected()?.values.at(-1)).toMatchObject({ code: 'DR', display: 'Dr' });
    await s.relabel('DR', 'Doctor');
    expect(s.selected()?.values.find((v) => v.code === 'DR')?.display).toBe('Doctor');
    const codes = s.selected()!.values.map((v) => v.code);
    await s.reorder([...codes].reverse());
    expect(s.selected()?.values[0]?.code).toBe('DR');
    await s.deactivate('DR');
    expect(s.selected()?.values.find((v) => v.code === 'DR')?.active).toBe(false);
  });
});
