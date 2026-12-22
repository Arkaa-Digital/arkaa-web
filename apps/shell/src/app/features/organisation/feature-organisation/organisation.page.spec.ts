import { Injector, runInInjectionContext } from '@angular/core';
import {
  type FacilityRecord,
  InMemoryOrganisationApi,
  type NewFacility,
  OrganisationApi,
} from '@arkaa/core';
import { Toasts } from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import { FacilitiesStore } from '../data-access';
import { Organisation } from './organisation.page';
import { facilityRows, facilityStatus, facilityTone } from './organisation-view';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends Organisation {
  readonly state = {
    profile: this.profile,
    facility: this.facility,
    facilities: this.facilities,
    dirty: this.dirty,
    drawerOpen: this.drawerOpen,
    drawerError: this.drawerError,
    editingId: this.editingId,
    confirming: this.confirming,
  };
  run = {
    saveProfile: () => this.saveProfile(),
    reset: () => this.resetProfile(),
    edit: (f: FacilityRecord | null) => this.edit(f),
    act: (action: string, f: FacilityRecord) => this.act(action, f),
    saveFacility: () => this.saveFacility(),
    deactivate: () => this.deactivate(),
    source: (text: string) =>
      this.source({ searchType: 'name', text, filters: {}, cursor: null, sort: null }),
  };
}

// 20:00 UTC on 31 Dec is already 1 Jan in the tenant time zone Asia/Kolkata (UTC+05:30).
const nearMidnight = new Date('2026-12-31T20:00:00Z');

async function open() {
  const api = new InMemoryOrganisationApi();
  api.now = () => nearMidnight;
  const toasts = { show: vi.fn() };
  const injector = Injector.create({
    providers: [
      { provide: OrganisationApi, useValue: api },
      { provide: Toasts, useValue: toasts },
      FacilitiesStore,
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  screen.now = () => nearMidnight;
  await vi.waitFor(() => expect(screen.state.facilities().length).toBeGreaterThan(0));
  return { api, screen, toasts };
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

function fill(screen: Screen, f: NewFacility) {
  screen.state.facility.setValue({ ...f, hfrId: f.hfrId ?? '', gstin: f.gstin ?? '' });
}

describe('Organisation screen (TEN-S01/S02, DOC-007 03)', () => {
  it('BR-TEN-02: an inherited time zone deactivates from the tenant-local day across UTC midnight', async () => {
    const { api, screen, toasts } = await open();
    const spy = vi.spyOn(api, 'deactivateFacility');
    const added = await api.addFacility(facility('INH1'));
    screen.run.act('deactivate', added);
    expect(screen.state.confirming()).toBe(true);
    await screen.run.deactivate();
    expect(spy).toHaveBeenCalledWith(added.id, '2027-01-01');
    expect(toasts.show).toHaveBeenCalledWith('success', expect.stringContaining('2027-01-01'));
  });

  it("uses the facility's own time zone when it has one", async () => {
    const { api, screen } = await open();
    const spy = vi.spyOn(api, 'deactivateFacility');
    const added = await api.addFacility({ ...facility('OWN1'), timezone: 'America/New_York' });
    screen.run.act('deactivate', added);
    await screen.run.deactivate();
    expect(spy).toHaveBeenCalledWith(added.id, '2026-12-31');
  });

  it('does not ask again for a facility that is already deactivated', async () => {
    const { screen, toasts } = await open();
    const f = { ...screen.state.facilities()[0]!, inactiveFrom: '2027-01-01' };
    screen.run.act('deactivate', f);
    expect(screen.state.confirming()).toBe(false);
    expect(toasts.show).toHaveBeenCalledWith('info', expect.stringContaining('already'));
  });

  it('fills the profile form, tracks unsaved changes and cancels them', async () => {
    const { screen } = await open();
    await vi.waitFor(() => expect(screen.state.profile.value.legalName).not.toBe(''));
    expect(screen.hasUnsavedChanges()).toBe(false);
    const original = screen.state.profile.value.displayName;
    screen.state.profile.controls.displayName.setValue('Changed');
    screen.state.profile.markAsDirty();
    expect(screen.hasUnsavedChanges()).toBe(true);
    screen.run.reset();
    expect(screen.state.profile.value.displayName).toBe(original);
    expect(screen.state.dirty()).toBe(false);
  });

  it('saves the profile with a toast, and shows rule messages under invalid fields', async () => {
    const { api, screen, toasts } = await open();
    await vi.waitFor(() => expect(screen.state.profile.value.legalName).not.toBe(''));
    const spy = vi.spyOn(api, 'updateProfile');
    await screen.run.saveProfile();
    expect(spy).toHaveBeenCalledOnce();
    expect(toasts.show).toHaveBeenCalledWith('success', 'Hospital profile saved');
    screen.state.profile.controls.legalName.setValue('');
    screen.state.profile.controls.mobile.setValue('123');
    await screen.run.saveProfile();
    expect(spy).toHaveBeenCalledOnce();
    expect(screen.state.profile.controls.legalName.errors).toEqual({
      rule: 'Enter the legal name',
    });
    expect(screen.state.profile.controls.mobile.errors).toEqual({
      rule: 'Enter a 10-digit mobile number',
    });
  });

  it('adds a facility, then refuses a duplicate code with a clear message', async () => {
    const { screen, toasts } = await open();
    screen.run.edit(null);
    expect(screen.state.drawerOpen()).toBe(true);
    fill(screen, facility('DUP1'));
    await screen.run.saveFacility();
    expect(toasts.show).toHaveBeenCalledWith('success', 'Synthetic facility DUP1 saved');
    expect(screen.state.drawerOpen()).toBe(false);
    screen.run.edit(null);
    fill(screen, facility('DUP1'));
    await screen.run.saveFacility();
    expect(screen.state.drawerError()).toBe('This facility code is already used in the hospital');
  });

  it('edits an existing facility and flags invalid fields', async () => {
    const { screen } = await open();
    screen.run.edit(null);
    fill(screen, facility('EDT1'));
    await screen.run.saveFacility();
    const saved = screen.state.facilities().find((f) => f.code === 'EDT1')!;
    screen.run.act('edit', saved);
    expect(screen.state.editingId()).toBe(saved.id);
    expect(screen.state.facility.value.code).toBe('EDT1');
    screen.state.facility.controls.name.setValue('');
    await screen.run.saveFacility();
    expect(screen.state.drawerError()).toBe('Check the highlighted fields');
    expect(screen.state.facility.controls.name.errors).toEqual({ rule: 'Enter the facility name' });
  });

  it('lists facilities by name with readable types and finds them by name or code', async () => {
    const { screen } = await open();
    const all = await screen.run.source('');
    expect(all.rows.length).toBe(screen.state.facilities().length);
    expect(all.rows.every((row) => !/^[A-Z_]+$/.test(row.type))).toBe(true);
    const first = all.rows[0]!;
    expect((await screen.run.source(first.code.toLowerCase())).rows.map((r) => r.id)).toContain(
      first.id,
    );
  });
});

describe('facility rows', () => {
  const base: FacilityRecord = {
    ...facility('A1'),
    id: 'a',
    name: 'Zeta',
    active: true,
    inactiveFrom: null,
  };

  it('words the status and picks its tone', () => {
    expect(facilityStatus(base)).toBe('Active');
    expect(facilityStatus({ ...base, inactiveFrom: '2027-01-01' })).toBe('Active until 2027-01-01');
    expect(facilityStatus({ ...base, active: false, inactiveFrom: '2026-01-01' })).toBe('Inactive');
    expect(facilityTone('Active')).toBe('done');
    expect(facilityTone('Active until 2027-01-01')).toBe('waiting');
    expect(facilityTone('Inactive')).toBe('neutral');
  });

  it('sorts by name and shows the type label, never the code', () => {
    const rows = facilityRows(
      [base, { ...base, id: 'b', code: 'B1', name: 'Alpha', type: 'DAY_CARE' }],
      '',
    );
    expect(rows.map((r) => [r.name, r.type])).toEqual([
      ['Alpha', 'Day care centre'],
      ['Zeta', 'Hospital'],
    ]);
  });
});
