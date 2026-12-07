import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryOrganisationApi, OrganisationApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { FacilitiesStore } from './facilities.store';

/** Synthetic data only. */
function store() {
  const api = new InMemoryOrganisationApi();
  const injector = Injector.create({
    providers: [{ provide: OrganisationApi, useValue: api }, FacilitiesStore],
  });
  return { api, store: runInInjectionContext(injector, () => injector.get(FacilitiesStore)) };
}

const facility = {
  code: 'ZZF1',
  name: 'Test clinic',
  type: 'HOSPITAL' as const,
  stateCode: '29',
  timezone: 'Asia/Kolkata',
  hfrId: null,
  nabhStatus: 'NONE' as const,
  gstin: null,
};

describe('FacilitiesStore', () => {
  it('loads the tenant profile and the facilities', async () => {
    const { api, store: s } = store();
    await s.load();
    expect(s.profile()?.code).toBe('DEMO');
    expect(s.ids().length).toBe((await api.facilities()).length);
  });

  it('keeps the saved profile', async () => {
    const { store: s } = store();
    await s.load();
    const p = s.profile()!;
    await s.saveProfile({ ...p, displayName: 'Renamed' });
    expect(s.profile()?.displayName).toBe('Renamed');
  });

  it('adds, updates and deactivates a facility in place', async () => {
    const { store: s } = store();
    await s.load();
    const before = s.ids().length;
    const added = await s.addFacility(facility);
    expect(s.ids().length).toBe(before + 1);
    await s.updateFacility(added.id, { ...facility, name: 'Renamed clinic' });
    expect(s.entityMap()[added.id]?.name).toBe('Renamed clinic');
    const gone = await s.deactivate(added.id, '2026-12-08');
    expect(s.entityMap()[added.id]).toEqual(gone);
    expect(s.ids().length).toBe(before + 1);
  });
});
