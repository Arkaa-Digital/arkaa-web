import { describe, expect, it } from 'vitest';
import {
  canSetBedState,
  InMemoryOrganisationStructureApi,
  OrganisationStructureError,
  validateBed,
  validateRoom,
  validateWard,
} from './organisation-structure';

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';
const ward = {
  code: 'icu-2',
  name: ' ICU 2 ',
  type: 'ICU' as const,
  genderRule: 'ANY' as const,
  departmentId: null,
  floor: ' 2 ',
  nursingStation: '',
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

describe('TEN-S04 rules', () => {
  it('requires ward code and name, room and bed numbers', () => {
    expect(validateWard(ward)).toEqual({});
    expect(validateWard({ ...ward, code: 'a b', name: ' ' })).toEqual({
      code: expect.any(String),
      name: expect.any(String),
    });
    expect(validateRoom({ roomNo: '201', roomClass: 'ICU', isolation: false })).toEqual({});
    expect(validateRoom({ roomNo: '', roomClass: 'ICU', isolation: false })).toHaveProperty(
      'roomNo',
    );
    expect(validateBed({ bedNo: '1', bedClass: 'ICU', roomId: null })).toEqual({});
    expect(validateBed({ bedNo: '1/2', bedClass: 'ICU', roomId: null })).toHaveProperty('bedNo');
  });

  it('BR-TEN-06: only BLOCKED or MAINTENANCE, and back to ACTIVE; never RETIRED', () => {
    expect(canSetBedState('ACTIVE', 'BLOCKED')).toBe(true);
    expect(canSetBedState('ACTIVE', 'MAINTENANCE')).toBe(true);
    expect(canSetBedState('MAINTENANCE', 'BLOCKED')).toBe(true);
    expect(canSetBedState('BLOCKED', 'ACTIVE')).toBe(true);
    expect(canSetBedState('MAINTENANCE', 'ACTIVE')).toBe(true);
    expect(canSetBedState('ACTIVE', 'ACTIVE')).toBe(false);
    expect(canSetBedState('ACTIVE', 'RETIRED')).toBe(false);
    expect(canSetBedState('RETIRED', 'ACTIVE')).toBe(false);
  });
});

describe('InMemoryOrganisationStructureApi: wards, rooms and beds', () => {
  it('shows the synthetic ward tree of a facility only', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [general] = await api.wardTree(MAIN);
    expect(general?.ward.code).toBe('GW-1');
    expect(general?.rooms[0]?.beds.map((b) => b.bedNo)).toEqual(['101-A']);
    expect(await api.wardTree(CITY)).toEqual([]);
  });

  it('adds a ward, a room and beds; codes and numbers are upper case and unique', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const icu = await api.addWard(MAIN, ward);
    expect(icu).toMatchObject({ code: 'ICU-2', name: 'ICU 2', floor: '2', nursingStation: null });
    await rejects(api.addWard(MAIN, { ...ward, code: 'ICU-2' }), 'duplicate-code');
    expect((await api.addWard(CITY, ward)).code).toBe('ICU-2');

    const room = await api.addRoom(icu.id, { roomNo: 'r1', roomClass: 'ICU', isolation: false });
    await rejects(api.addRoom(icu.id, { ...room, roomNo: 'R1' }), 'duplicate-code');
    const bed = await api.addBed(icu.id, { bedNo: 'r1-a', bedClass: 'ICU', roomId: room.id });
    const loose = await api.addBed(icu.id, { bedNo: 'T-1', bedClass: 'ICU', roomId: null });
    await rejects(
      api.addBed(icu.id, { bedNo: 'R1-A', bedClass: 'ICU', roomId: null }),
      'duplicate-code',
    );
    expect(bed).toMatchObject({ bedNo: 'R1-A', state: 'ACTIVE', blockedReason: null });

    const node = (await api.wardTree(MAIN)).find((n) => n.ward.id === icu.id);
    expect(node).toEqual({ ward: icu, rooms: [{ room, beds: [bed] }], beds: [loose] });
  });

  it('rejects a ward for an unknown facility with or without a department', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [mainDepartment] = await api.departments(MAIN);
    const unknown = '0190a000-0000-7000-8000-0000000000ff';
    await rejects(api.addWard(unknown, ward), 'not-found');
    await rejects(api.addWard(unknown, { ...ward, departmentId: mainDepartment!.id }), 'not-found');
    expect(await api.wardTree(unknown)).toEqual([]);
  });

  it('keeps a ward in its facility and a bed in a room of its own ward', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [cityDepartment] = await api.departments(CITY);
    await rejects(
      api.addWard(MAIN, { ...ward, departmentId: cityDepartment!.id }),
      'invalid',
      'departmentId',
    );
    const first = await api.addWard(MAIN, ward);
    const second = await api.addWard(MAIN, { ...ward, code: 'W-3' });
    const room = await api.addRoom(second.id, {
      roomNo: '1',
      roomClass: 'GENERAL',
      isolation: false,
    });
    await rejects(
      api.addBed(first.id, { bedNo: '9', bedClass: 'GENERAL', roomId: room.id }),
      'invalid',
      'roomId',
    );
    await rejects(
      api.addRoom('missing', { roomNo: '1', roomClass: 'GENERAL', isolation: false }),
      'not-found',
    );
    await rejects(
      api.addBed('missing', { bedNo: '1', bedClass: 'GENERAL', roomId: null }),
      'not-found',
    );
  });

  it('edits keep the ward code, room number and bed number', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const icu = await api.addWard(MAIN, ward);
    const renamed = await api.updateWard(icu.id, { ...ward, code: 'NEW', name: 'ICU two' });
    expect(renamed).toMatchObject({ code: 'ICU-2', name: 'ICU two' });
    const room = await api.addRoom(icu.id, { roomNo: '1', roomClass: 'GENERAL', isolation: false });
    const edited = await api.updateRoom(room.id, {
      roomNo: '2',
      roomClass: 'SUITE',
      isolation: true,
    });
    expect(edited).toMatchObject({ roomNo: '1', roomClass: 'SUITE', isolation: true });
    const bed = await api.addBed(icu.id, { bedNo: '9', bedClass: 'GENERAL', roomId: null });
    const moved = await api.updateBed(bed.id, {
      bedNo: '10',
      bedClass: 'PRIVATE',
      roomId: room.id,
    });
    expect(moved).toMatchObject({ bedNo: '9', bedClass: 'PRIVATE', roomId: room.id });
    await rejects(api.updateWard('missing', ward), 'not-found');
  });

  it('BR-TEN-06: blocks a bed with a reason and returns it to ACTIVE', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const icu = await api.addWard(MAIN, ward);
    const bed = await api.addBed(icu.id, { bedNo: '1', bedClass: 'ICU', roomId: null });

    await rejects(api.setBedState(bed.id, 'BLOCKED', '  '), 'invalid', 'blockedReason');
    await rejects(
      api.setBedState(bed.id, 'MAINTENANCE', 'x'.repeat(201)),
      'invalid',
      'blockedReason',
    );
    const blocked = await api.setBedState(bed.id, 'BLOCKED', ' Oxygen line repair ');
    expect(blocked).toMatchObject({ state: 'BLOCKED', blockedReason: 'Oxygen line repair' });
    expect(await api.setBedState(bed.id, 'ACTIVE')).toMatchObject({
      state: 'ACTIVE',
      blockedReason: null,
    });
    await rejects(api.setBedState(bed.id, 'RETIRED', 'closing'), 'not-allowed');
    await rejects(api.setBedState('missing', 'BLOCKED', 'x'), 'not-found');
  });
});
