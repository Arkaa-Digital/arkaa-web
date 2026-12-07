import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryOrganisationStructureApi, OrganisationStructureApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { WardsStore } from './wards.store';

const MAIN = '0190a000-0000-7000-8000-000000000001';

/** Synthetic data only. */
function store() {
  const api = new InMemoryOrganisationStructureApi();
  const injector = Injector.create({
    providers: [{ provide: OrganisationStructureApi, useValue: api }, WardsStore],
  });
  return { api, store: runInInjectionContext(injector, () => injector.get(WardsStore)) };
}

describe('WardsStore', () => {
  it('loads the ward tree keyed by ward id with the departments', async () => {
    const { api, store: s } = store();
    await s.load(MAIN);
    const tree = await api.wardTree(MAIN);
    expect(s.ids()).toEqual(tree.map((n) => n.ward.id));
    expect(s.departments().length).toBe((await api.departments(MAIN)).length);
  });

  it('reloads the tree after a change so the new node is present', async () => {
    const { store: s } = store();
    await s.load(MAIN);
    const ward = s.entities()[0]?.ward;
    if (!ward) throw new Error('seed has wards');
    await s.saveWard(ward.id, { ...ward, name: 'Renamed ward' });
    expect(s.entityMap()[ward.id]?.ward.name).toBe('Renamed ward');
  });
});
