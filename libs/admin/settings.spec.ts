import { Injector, runInInjectionContext } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { FacilityStore } from '../core/facility';
import { SettingsApi } from '../core/settings';
import { InMemorySettingsApi } from '../core/settings-memory';
import { ShellSession } from '../core/shell-session';
import { ConfigurationCentre } from './settings';

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';
const DISCOUNT = 'cfg:bill.discount.max_percent_without_approval';
const flush = () => new Promise((done) => setTimeout(done));

function setup() {
  const api = new InMemorySettingsApi();
  const facilities = new FacilityStore({ getItem: () => null, setItem: () => undefined });
  facilities.load('user-1', [
    { id: MAIN, name: 'Main Hospital' },
    { id: CITY, name: 'City Clinic' },
  ]);
  facilities.select(MAIN);
  const injector = Injector.create({
    providers: [
      { provide: SettingsApi, useValue: api },
      { provide: ShellSession, useValue: { facilities } },
    ],
  });
  const screen = runInInjectionContext(injector, () => new ConfigurationCentre());
  return { api, screen };
}

describe('ConfigurationCentre (CFG-S01)', () => {
  it('lists keys by module and narrows them by search', async () => {
    const { screen } = setup();
    await flush();
    expect(screen['groups']().map((g) => g.module)).toEqual(['BIL', 'NUM', 'PAT', 'SHL']);
    await screen['search']('idle');
    expect(screen['groups']().flatMap((g) => g.keys.map((k) => k.name))).toEqual([
      'Idle sign-out time',
    ]);
  });

  it('shows the effective value and its source for each level', async () => {
    const { screen } = setup();
    await screen['open'](DISCOUNT);
    expect(screen['source']()).toBe('tenant');
    expect(screen['draft']()).toBe('8');
    screen['setLevel']('facility');
    await flush();
    expect(screen['effective']().value).toBe(8);
    await screen['setFacility'](CITY);
    expect(screen['source']()).toBe('facility City Clinic');
    screen['setLevel']('department');
    await screen['setFacility'](MAIN);
    expect(screen['source']()).toBe('department Billing');
    expect(screen['range'](screen['selected']()!.key)).toBe('Allowed: 0 to 100.');
  });

  it('rejects an out-of-range value and saves a valid one (TC-CFG-04)', async () => {
    const { screen } = setup();
    await screen['open'](DISCOUNT);
    screen['draft'].set('150');
    await screen['save']();
    expect(screen['error']()).toBe('Enter a number from 0 to 100');
    expect(screen['effective']().value).toBe(8);
    screen['draft'].set('6');
    await screen['save']();
    expect(screen['message']()).toBe('Saved.');
    expect(screen['effective']().value).toBe(6);
  });

  it('saves keys that need approval as pending', async () => {
    const { screen } = setup();
    await screen['open']('cfg:bill.tax.inclusive_pricing');
    screen['draft'].set('true');
    await screen['save']();
    expect(screen['message']()).toBe('Saved as pending: needs a second approver.');
    expect(screen['show'](screen['effective']().value)).toBe('No');
  });

  it('shows the newer value on a save conflict and does not overwrite it', async () => {
    const { api, screen } = setup();
    await screen['open'](DISCOUNT);
    await api.setOverride(DISCOUNT, {
      level: 'tenant',
      scopeId: null,
      value: 9,
      expectedVersion: 1,
    });
    screen['draft'].set('4');
    await screen['save']();
    expect(screen['error']()).toBe(
      'Someone else saved a newer value (9). Your change was not saved.',
    );
    expect(screen['effective']().value).toBe(9);
  });
});
