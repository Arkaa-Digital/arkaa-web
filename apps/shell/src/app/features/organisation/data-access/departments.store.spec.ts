import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryOrganisationStructureApi, OrganisationStructureApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { DepartmentsStore } from './departments.store';

const MAIN = '0190a000-0000-7000-8000-000000000001';

/** Synthetic data only. */
function store() {
  const api = new InMemoryOrganisationStructureApi();
  const injector = Injector.create({
    providers: [{ provide: OrganisationStructureApi, useValue: api }, DepartmentsStore],
  });
  return { api, store: runInInjectionContext(injector, () => injector.get(DepartmentsStore)) };
}

describe('DepartmentsStore', () => {
  it('loads departments and cost centres for the facility with centre labels', async () => {
    const { api, store: s } = store();
    await s.load(MAIN);
    expect(s.ids().length).toBe((await api.departments(MAIN)).length);
    expect(s.centreLabels()['cc-main-1']).toBe('CC-100 Medicine');
  });

  it('adds to the loaded facility and updates in place', async () => {
    const { store: s } = store();
    await s.load(MAIN);
    const before = s.ids().length;
    const input = {
      code: 'ZZD',
      name: 'Test department',
      type: 'CLINICAL' as const,
      specialty: null,
      costCentreId: null,
    };
    const added = await s.add(input);
    expect(s.ids().length).toBe(before + 1);
    await s.update(added.id, { ...input, name: 'Renamed department' });
    expect(s.ids().length).toBe(before + 1);
    expect(s.entityMap()[added.id]?.name).toBe('Renamed department');
  });
});
