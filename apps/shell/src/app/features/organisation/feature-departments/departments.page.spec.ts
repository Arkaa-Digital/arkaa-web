import { Injector, runInInjectionContext } from '@angular/core';
import {
  type Department,
  type DepartmentInput,
  InMemoryOrganisationStructureApi,
  OrganisationStructureApi,
  OrganisationStructureError,
  ShellSession,
} from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { DepartmentsStore } from '../data-access';
import { Departments, structureErrors } from './departments.page';

const MAIN = '0190a000-0000-7000-8000-000000000001';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends Departments {
  readonly state = {
    departments: this.departments,
    centres: this.centres,
    drawerOpen: this.drawerOpen,
    drawerError: this.drawerError,
    errors: this.errors,
    message: this.message,
    form: this.form,
  };
  readonly act = {
    edit: (d: Department | null) => this.edit(d),
    patch: (change: Partial<DepartmentInput>) => this.form.patchValue(change),
    save: () => this.save(),
    centreName: (id: string | null) => this.centreLabels()[id ?? ''] ?? '-',
  };
}

async function open(facilityId = MAIN) {
  const api = new InMemoryOrganisationStructureApi();
  const injector = Injector.create({
    providers: [
      { provide: OrganisationStructureApi, useValue: api },
      DepartmentsStore,
      { provide: ShellSession, useValue: { facilities: { current: () => ({ id: facilityId }) } } },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.centres().length).toBeGreaterThan(0));
  return { api, screen };
}

describe('Departments screen (TEN-S03)', () => {
  it('lists the departments of the current facility with their cost centre', async () => {
    const { screen } = await open();
    expect(screen.state.departments().map((d) => d.code)).toEqual(['GEN-MED']);
    expect(screen.act.centreName('cc-main-1')).toBe('CC-100 Medicine');
    expect(screen.act.centreName(null)).toBe('-');
  });

  it('adds a department with an upper-cased code', async () => {
    const { screen } = await open();
    screen.act.edit(null);
    screen.act.patch({ code: 'card', name: 'Cardiology', specialty: 'Cardiology' });
    screen.act.patch({ costCentreId: 'cc-main-1', type: 'CLINICAL' });
    await screen.act.save();
    expect(screen.state.drawerOpen()).toBe(false);
    expect(screen.state.message()).toBe('Department CARD saved.');
    expect(screen.state.departments().map((d) => d.code)).toContain('CARD');
  });

  it('shows field errors and does not save an invalid department', async () => {
    const { api, screen } = await open();
    const add = vi.spyOn(api, 'addDepartment');
    screen.act.edit(null);
    screen.act.patch({ code: 'bad code!', name: ' ' });
    await screen.act.save();
    expect(add).not.toHaveBeenCalled();
    expect(screen.state.errors()['code']).toContain('letters, digits');
    expect(screen.state.errors()['name']).toBe('Enter the department name');
    expect(screen.state.drawerOpen()).toBe(true);
  });

  it('refuses a duplicate code in the facility', async () => {
    const { screen } = await open();
    screen.act.edit(null);
    screen.act.patch({ code: 'gen-med', name: 'Again' });
    await screen.act.save();
    expect(screen.state.drawerError()).toBe('This code is already used in the facility');
    expect(screen.state.drawerOpen()).toBe(true);
  });

  it('edits a department and keeps its code (BR-TEN-01)', async () => {
    const { screen } = await open();
    const existing = screen.state.departments()[0]!;
    screen.act.edit(existing);
    screen.act.patch({ name: 'Internal Medicine', code: 'OTHER' });
    await screen.act.save();
    const saved = screen.state.departments()[0]!;
    expect(saved.name).toBe('Internal Medicine');
    expect(saved.code).toBe('GEN-MED');
  });

  it('keeps the drawer in a typed reactive form and resets it per record', async () => {
    const { screen } = await open();
    const existing = screen.state.departments()[0]!;
    screen.act.edit(existing);
    expect(screen.state.form.controls.code.value).toBe(existing.code);
    screen.act.patch({ specialty: '  ' });
    screen.act.edit(null);
    expect(screen.state.form.getRawValue()).toEqual({
      code: '',
      name: '',
      type: 'CLINICAL',
      specialty: null,
      costCentreId: null,
    });
  });

  it('maps adapter failures to drawer messages', () => {
    const err = (code: OrganisationStructureError['code'], fields = {}) =>
      structureErrors(new OrganisationStructureError(code, fields));
    expect(err('not-allowed').message).toBe('This change is not allowed');
    expect(err('not-found').message).toBe('The record no longer exists');
    expect(err('invalid', { costCentreId: 'x' }).fields).toEqual({ costCentreId: 'x' });
    expect(structureErrors(new Error('offline')).message).toBe('Could not save; try again');
  });
});
