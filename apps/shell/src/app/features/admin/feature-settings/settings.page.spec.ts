import { Injector, runInInjectionContext } from '@angular/core';
import { FacilityStore, InMemorySettingsApi, SettingsApi, ShellSession } from '@arkaa/core';
import { Toasts } from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import { ConfigurationCentre } from './settings.page';
import { optionLabel, settingsGroups } from './settings-view';

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';
const DISCOUNT = 'cfg:bill.discount.max_percent_without_approval';
const TAX = 'cfg:bill.tax.inclusive_pricing';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends ConfigurationCentre {
  readonly state = {
    groups: this.groups,
    rows: this.rows,
    dirty: this.dirtyKeys,
    level: this.level,
  };
  run = {
    open: (module: string) => this.open(this.groups().find((g) => g.module === module)!),
    place: (id: string) => this.setPlace(id),
    department: (id: string) => this.setDepartment(id),
    draft: (key: string, value: string) => this.setDraft(key, value),
    save: () => this.save(),
    cancel: () => this.cancel(),
  };
  row(key: string) {
    return this.rows().find((r) => r.key.key === key)!;
  }
}

async function setup() {
  const api = new InMemorySettingsApi();
  const facilities = new FacilityStore({ getItem: () => null, setItem: () => undefined });
  facilities.load('user-1', [
    { id: MAIN, name: 'Main Hospital' },
    { id: CITY, name: 'City Clinic' },
  ]);
  facilities.select(MAIN);
  const toasts = { show: vi.fn() };
  const injector = Injector.create({
    providers: [
      { provide: SettingsApi, useValue: api },
      { provide: ShellSession, useValue: { facilities } },
      { provide: Toasts, useValue: toasts },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.rows().length).toBeGreaterThan(0));
  return { api, screen, toasts };
}

describe('Configuration Centre (CFG-S01, DOC-007 05)', () => {
  it('groups settings by readable module names and opens the first group', async () => {
    const { screen } = await setup();
    expect(screen.state.groups().map((g) => g.label)).toEqual([
      'Billing',
      'Numbering',
      'Patients',
      'Session',
    ]);
    expect(screen.row(DISCOUNT).meta).toBe('Set for the whole hospital');
    expect(screen.row(DISCOUNT).value).toBe('8');
  });

  it('shows the value and its source at a facility and a department (BR-CFG-01)', async () => {
    const { screen } = await setup();
    await screen.run.place(CITY);
    expect(screen.row(DISCOUNT).value).toBe('5');
    expect(screen.row(DISCOUNT).meta).toBe('Set for City Clinic');
    await screen.run.place(MAIN);
    expect(screen.row(DISCOUNT).meta).toBe('Set for the whole hospital');
    screen.run.department('0190a000-0000-7000-8000-0000000000d1');
    expect(screen.state.level()).toBe('department');
    expect(screen.row(DISCOUNT).value).toBe('3');
    screen.run.department('');
    expect(screen.state.level()).toBe('facility');
    await screen.run.place('');
    expect(screen.state.level()).toBe('tenant');
  });

  it('saves a changed value, keeps a wrong one with its message, and cancels edits', async () => {
    const { screen, toasts } = await setup();
    screen.run.draft(DISCOUNT, '150');
    expect(screen.hasUnsavedChanges()).toBe(true);
    await screen.run.save();
    expect(screen.row(DISCOUNT).error).toBe('Enter a number from 0 to 100');
    screen.run.draft(DISCOUNT, '6');
    expect(screen.row(DISCOUNT).error).toBe('');
    await screen.run.save();
    expect(toasts.show).toHaveBeenCalledWith('success', 'Setting saved');
    expect(screen.row(DISCOUNT).value).toBe('6');
    expect(screen.hasUnsavedChanges()).toBe(false);
    screen.run.draft(DISCOUNT, '7');
    screen.run.cancel();
    expect(screen.row(DISCOUNT).value).toBe('6');
  });

  it('saves a value that needs a second approver as pending', async () => {
    const { screen, toasts } = await setup();
    screen.run.draft(TAX, 'true');
    await screen.run.save();
    expect(toasts.show).toHaveBeenCalledWith('info', 'Saved as pending: needs a second approver');
    expect(screen.row(TAX).value).toBe('false');
    expect(screen.row(TAX).meta).toContain('waiting for approval: Yes');
  });

  it('reports a conflict when someone else saved first', async () => {
    const { api, screen } = await setup();
    await api.setOverride(DISCOUNT, {
      level: 'tenant',
      scopeId: null,
      value: 9,
      expectedVersion: 1,
    });
    screen.run.draft(DISCOUNT, '4');
    await screen.run.save();
    expect(screen.row(DISCOUNT).error).toMatch(/Someone else saved a newer value/);
    expect(screen.row(DISCOUNT).stored).toBe('9');
    expect(screen.row(DISCOUNT).value).toBe('4');
  });
});

describe('settings wording', () => {
  it('names groups and options in words, never by code', () => {
    expect(settingsGroups([{ module: 'XYZ', keys: [] }])[0]?.label).toBe('Other settings');
    expect(optionLabel('YEARLY')).toBe('Yearly');
    expect(optionLabel('WARN_ONLY')).toBe('Warn only');
  });
});
