import { Injector, runInInjectionContext } from '@angular/core';
import {
  type FacilityRecord,
  InMemoryOrganisationApi,
  type NewFacility,
  OrganisationApi,
} from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { FacilitiesStore } from '../data-access';
import { Organisation } from './organisation.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends Organisation {
  readonly state = {
    profile: this.profile,
    facilities: this.facilities,
    profileErrors: this.profileErrors,
    facilityErrors: this.facilityErrors,
    drawerOpen: this.drawerOpen,
    drawerError: this.drawerError,
    editingId: this.editingId,
    message: this.message,
  };
  setDraft(draft: NewFacility) {
    this.draft = draft;
  }
  run = {
    saveProfile: () => this.saveProfile(),
    edit: (f: FacilityRecord | null) => this.edit(f),
    saveFacility: () => this.saveFacility(),
    deactivate: (f: FacilityRecord) => this.deactivate(f),
  };
}

// 20:00 UTC on 31 Dec is already 1 Jan in the tenant time zone Asia/Kolkata (UTC+05:30).
const nearMidnight = new Date('2026-12-31T20:00:00Z');

async function open() {
  const api = new InMemoryOrganisationApi();
  api.now = () => nearMidnight;
  const injector = Injector.create({
    providers: [{ provide: OrganisationApi, useValue: api }, FacilitiesStore],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  screen.now = () => nearMidnight;
  await vi.waitFor(() => expect(screen.state.profile()).not.toBeNull());
  return { api, screen };
}

const facility = (code: string): NewFacility => ({
  code,
  name: `Synthetic facility ${code}`,
  type: 'HOSPITAL',
  stateCode: '29',
  timezone: '',
  hfrId: null,
  nabhStatus: 'NONE',
  gstin: null,
});

describe('Organisation screen (TEN-S01/S02)', () => {
  it('BR-TEN-02: an inherited time zone deactivates from the tenant-local day across UTC midnight', async () => {
    const { api, screen } = await open();
    const spy = vi.spyOn(api, 'deactivateFacility');
    const added = await api.addFacility(facility('INH1'));
    await screen.run.deactivate({ ...added, timezone: '' });
    expect(spy).toHaveBeenCalledWith(added.id, '2027-01-01');
    expect(screen.state.message()).toContain('2027-01-01');
  });

  it("uses the facility's own time zone when it has one", async () => {
    const { api, screen } = await open();
    const spy = vi.spyOn(api, 'deactivateFacility');
    const added = await api.addFacility({ ...facility('OWN1'), timezone: 'America/New_York' });
    await screen.run.deactivate(added);
    expect(spy).toHaveBeenCalledWith(added.id, '2026-12-31');
  });

  it('saves the profile and shows field errors for an invalid one', async () => {
    const { screen } = await open();
    await screen.run.saveProfile();
    expect(screen.state.message()).toBe('Profile saved.');
    screen.state.profile.set({ ...screen.state.profile()!, legalName: '' });
    await screen.run.saveProfile();
    expect(Object.keys(screen.state.profileErrors())).toContain('legalName');
  });

  it('adds a facility, then refuses a duplicate code with a clear message', async () => {
    const { screen } = await open();
    screen.run.edit(null);
    expect(screen.state.drawerOpen()).toBe(true);
    screen.setDraft(facility('DUP1'));
    await screen.run.saveFacility();
    expect(screen.state.message()).toBe('Facility saved.');
    expect(screen.state.drawerOpen()).toBe(false);
    screen.run.edit(null);
    screen.setDraft(facility('DUP1'));
    await screen.run.saveFacility();
    expect(screen.state.drawerError()).toBe('This facility code is already used in the tenant');
  });

  it('edits an existing facility and flags invalid fields', async () => {
    const { screen } = await open();
    screen.run.edit(null);
    screen.setDraft(facility('EDT1'));
    await screen.run.saveFacility();
    const saved = screen.state.facilities().find((f) => f.code === 'EDT1')!;
    screen.run.edit(saved);
    expect(screen.state.editingId()).toBe(saved.id);
    screen.setDraft({ ...saved, name: '' });
    await screen.run.saveFacility();
    expect(screen.state.drawerError()).toBe('Check the highlighted fields');
  });
});
