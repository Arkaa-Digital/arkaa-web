import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryOrganisationApi, OrganisationApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { FacilitiesStore } from './facilities.store';

/** Synthetic data only. */
function store(api = new InMemoryOrganisationApi()) {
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

  it('keeps a facility added while the first load is still answering', async () => {
    const api = new InMemoryOrganisationApi();
    const stale = await api.facilities();
    let first = true;
    const facilities = api.facilities.bind(api);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    api.facilities = async () => {
      if (!first) return facilities();
      first = false;
      await held;
      return stale;
    };
    const { store: s } = store(api);
    const loading = s.load();
    const added = await s.addFacility(facility);
    release();
    await loading;
    expect(s.entityMap()[added.id]).toEqual(added);
  });

  it('keeps a profile saved while the first load is still answering', async () => {
    const api = new InMemoryOrganisationApi();
    const stale = await api.profile();
    let first = true;
    const profile = api.profile.bind(api);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    api.profile = async () => {
      if (!first) return profile();
      first = false;
      await held;
      return stale;
    };
    const { store: s } = store(api);
    const loading = s.load();
    await s.saveProfile({ ...stale, displayName: 'Renamed' });
    release();
    await loading;
    expect(s.profile()?.displayName).toBe('Renamed');
  });

  it('reads once when nothing is saved during the load', async () => {
    const api = new InMemoryOrganisationApi();
    let reads = 0;
    const facilities = api.facilities.bind(api);
    api.facilities = async () => {
      reads += 1;
      return facilities();
    };
    const { store: s } = store(api);
    await s.load();
    expect(reads).toBe(1);
  });
});
