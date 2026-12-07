import { describe, expect, it } from 'vitest';
import {
  canSetBedState,
  InMemoryOrganisationStructureApi,
  OrganisationStructureError,
  validateBed,
  validateDepartment,
  validateWard,
} from './organisation-structure';

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';

const department = {
  code: 'cardio',
  name: ' Cardiology ',
  type: 'CLINICAL' as const,
  specialty: 'CARDIOLOGY',
  costCentreId: null,
};
const ward = {
  code: 'icu-2',
  name: 'ICU 2',
  type: 'ICU' as const,
  genderRule: 'ANY' as const,
  departmentId: null,
  floor: '2',
  nursingStation: 'NS-2',
};

async function rejects(action: Promise<unknown>, code: string, field?: string) {
  const error = await action.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(OrganisationStructureError);
  expect((error as OrganisationStructureError).code).toBe(code);
  if (field) expect((error as OrganisationStructureError).fields[field]).toBeTruthy();
}

describe('TEN-S03/S04 rules', () => {
  it('validates department, ward and bed fields', () => {
    expect(validateDepartment(department)).toEqual({});
    expect(validateDepartment({ ...department, code: 'a b', name: ' ' })).toMatchObject({
      code: expect.any(String),
      name: expect.any(String),
    });
    expect(validateWard(ward)).toEqual({});
    expect(validateWard({ ...ward, code: '', name: '' })).toMatchObject({
      code: expect.any(String),
      name: expect.any(String),
    });
    expect(validateBed({ bedNo: '1', bedClass: 'ICU', roomId: null })).toEqual({});
    expect(validateBed({ bedNo: '', bedClass: 'ICU', roomId: null })).toHaveProperty('bedNo');
  });

  it('BR-TEN-06: the screen sets only BLOCKED or MAINTENANCE, and back to ACTIVE', () => {
    expect(canSetBedState('ACTIVE', 'BLOCKED')).toBe(true);
    expect(canSetBedState('ACTIVE', 'MAINTENANCE')).toBe(true);
    expect(canSetBedState('BLOCKED', 'ACTIVE')).toBe(true);
    expect(canSetBedState('MAINTENANCE', 'BLOCKED')).toBe(true);
    expect(canSetBedState('ACTIVE', 'RETIRED')).toBe(false);
    expect(canSetBedState('RETIRED', 'ACTIVE')).toBe(false);
    expect(canSetBedState('ACTIVE', 'ACTIVE')).toBe(false);
  });
});

describe('InMemoryOrganisationStructureApi', () => {
  it('lists synthetic departments and cost centres per facility', async () => {
    const api = new InMemoryOrganisationStructureApi();
    expect((await api.departments(MAIN)).length).toBeGreaterThan(0);
    expect((await api.costCentres(MAIN)).length).toBeGreaterThan(0);
    expect(await api.departments('unknown')).toEqual([]);
  });

  it('adds a department with an upper-case code unique per facility, unchanged by edits', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const added = await api.addDepartment(MAIN, department);
    expect(added).toMatchObject({ code: 'CARDIO', name: 'Cardiology', active: true });
    await rejects(api.addDepartment(MAIN, department), 'duplicate-code');
    expect((await api.addDepartment(CITY, department)).code).toBe('CARDIO');

    const edited = await api.updateDepartment(added.id, {
      ...department,
      code: 'X',
      name: 'Heart',
    });
    expect(edited).toMatchObject({ code: 'CARDIO', name: 'Heart' });
    await rejects(api.addDepartment(MAIN, { ...department, code: '' }), 'invalid', 'code');
    await rejects(api.updateDepartment('missing', department), 'not-found');
  });

  it('rejects a cost centre or a ward department from another facility', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [cityCentre] = await api.costCentres(CITY);
    const [cityDepartment] = await api.departments(CITY);
    await rejects(
      api.addDepartment(MAIN, { ...department, costCentreId: cityCentre!.id }),
      'invalid',
      'costCentreId',
    );
    await rejects(
      api.addWard(MAIN, { ...ward, departmentId: cityDepartment!.id }),
      'invalid',
      'departmentId',
    );
  });

  it('builds the ward, room and bed tree; room and bed numbers are unique per ward', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const icu = await api.addWard(MAIN, ward);
    expect(icu.code).toBe('ICU-2');
    await rejects(api.addWard(MAIN, ward), 'duplicate-code');

    const room = await api.addRoom(icu.id, { roomNo: '201', roomClass: 'ICU', isolation: false });
    await rejects(
      api.addRoom(icu.id, { roomNo: '201', roomClass: 'ICU', isolation: true }),
      'duplicate-code',
    );
    const bed = await api.addBed(icu.id, { bedNo: '201-A', bedClass: 'ICU', roomId: room.id });
    const loose = await api.addBed(icu.id, { bedNo: 'T-1', bedClass: 'ICU', roomId: null });
    await rejects(
      api.addBed(icu.id, { bedNo: '201-a', bedClass: 'ICU', roomId: null }),
      'duplicate-code',
    );
    expect(bed).toMatchObject({ state: 'ACTIVE', blockedReason: null });

    const tree = (await api.wardTree(MAIN)).find((node) => node.ward.id === icu.id);
    expect(tree?.rooms).toEqual([{ room, beds: [bed] }]);
    expect(tree?.beds).toEqual([loose]);
    expect(await api.wardTree(CITY)).not.toContainEqual(expect.objectContaining({ ward: icu }));
  });

  it('keeps a bed in a room of its own ward and its number on edit', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [first, second] = [
      await api.addWard(MAIN, ward),
      await api.addWard(MAIN, { ...ward, code: 'W3' }),
    ];
    const otherRoom = await api.addRoom(second.id, {
      roomNo: '1',
      roomClass: 'GENERAL',
      isolation: false,
    });
    await rejects(
      api.addBed(first.id, { bedNo: '9', bedClass: 'GENERAL', roomId: otherRoom.id }),
      'invalid',
      'roomId',
    );
    const bed = await api.addBed(first.id, { bedNo: '9', bedClass: 'GENERAL', roomId: null });
    const edited = await api.updateBed(bed.id, { bedNo: '10', bedClass: 'PRIVATE', roomId: null });
    expect(edited).toMatchObject({ bedNo: '9', bedClass: 'PRIVATE' });
    const room = await api.updateRoom(otherRoom.id, {
      roomNo: '2',
      roomClass: 'SUITE',
      isolation: true,
    });
    expect(room).toMatchObject({ roomNo: '1', roomClass: 'SUITE', isolation: true });
    const renamed = await api.updateWard(first.id, { ...ward, code: 'NEW', name: 'ICU two' });
    expect(renamed).toMatchObject({ code: 'ICU-2', name: 'ICU two' });
    await rejects(
      api.addRoom('missing', { roomNo: '1', roomClass: 'GENERAL', isolation: false }),
      'not-found',
    );
  });

  it('BR-TEN-06: blocks a bed with a reason and returns it to ACTIVE', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const icu = await api.addWard(MAIN, ward);
    const bed = await api.addBed(icu.id, { bedNo: '1', bedClass: 'ICU', roomId: null });

    await rejects(api.setBedState(bed.id, 'BLOCKED', '  '), 'invalid', 'blockedReason');
    const blocked = await api.setBedState(bed.id, 'BLOCKED', ' Oxygen line repair ');
    expect(blocked).toMatchObject({ state: 'BLOCKED', blockedReason: 'Oxygen line repair' });
    expect(await api.setBedState(bed.id, 'ACTIVE')).toMatchObject({
      state: 'ACTIVE',
      blockedReason: null,
    });
    await rejects(api.setBedState(bed.id, 'RETIRED', 'closing'), 'not-allowed');
    await rejects(api.setBedState('missing', 'BLOCKED', 'x'), 'not-found');
  });

  it('keeps data separate per adapter instance', async () => {
    const one = new InMemoryOrganisationStructureApi();
    await one.addWard(MAIN, ward);
    const other = new InMemoryOrganisationStructureApi();
    expect((await other.wardTree(MAIN)).map((node) => node.ward.code)).not.toContain('ICU-2');
  });
});
