import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import {
  canSetBedStatus,
  InMemoryOrganisationStructureApi,
  StructureError,
} from './organisation-structure';

const FACILITY = '0190a000-0000-7000-8000-000000000001';

async function setUp() {
  const api = new InMemoryOrganisationStructureApi();
  const ward = await firstValueFrom(
    api.addWard(FACILITY, { code: 'W-TEST', name: 'Test ward', type: 'GENERAL', floor: '2' }),
  );
  const room = await firstValueFrom(api.addRoom(ward.id, { number: 'R-201', category: 'PRIVATE' }));
  const bed = await firstValueFrom(api.addBed(room.id, { code: 'B-201-1', bedType: 'NORMAL' }));
  return { api, ward, room, bed };
}

describe('BR-TEN-06 bed status from TEN-S04', () => {
  it('allows BLOCKED and MAINTENANCE from AVAILABLE, and back to AVAILABLE', () => {
    expect(canSetBedStatus('AVAILABLE', 'BLOCKED')).toBe(true);
    expect(canSetBedStatus('AVAILABLE', 'MAINTENANCE')).toBe(true);
    expect(canSetBedStatus('BLOCKED', 'AVAILABLE')).toBe(true);
    expect(canSetBedStatus('MAINTENANCE', 'AVAILABLE')).toBe(true);
  });

  it('leaves statuses owned by IPD events read-only', () => {
    expect(canSetBedStatus('OCCUPIED', 'BLOCKED')).toBe(false);
    expect(canSetBedStatus('RESERVED', 'AVAILABLE')).toBe(false);
    expect(canSetBedStatus('CLEANING', 'MAINTENANCE')).toBe(false);
    expect(canSetBedStatus('AVAILABLE', 'OCCUPIED')).toBe(false);
  });
});

describe('InMemoryOrganisationStructureApi', () => {
  it('builds a ward, room and bed tree per facility; a new bed is AVAILABLE', async () => {
    const { api, bed } = await setUp();
    const tree = await firstValueFrom(api.tree(FACILITY));
    const ward = tree.find((item) => item.code === 'W-TEST');
    expect(ward?.rooms[0].number).toBe('R-201');
    expect(ward?.rooms[0].tariffClass).toBe('PRIVATE');
    expect(ward?.rooms[0].beds[0]).toMatchObject({ id: bed.id, status: 'AVAILABLE' });
  });

  it('blocks a bed with a reason and rejects a missing reason', async () => {
    const { api, bed } = await setUp();
    await expect(firstValueFrom(api.setBedStatus(bed.id, 'BLOCKED', ' '))).rejects.toThrow(
      new StructureError('no-reason'),
    );
    const blocked = await firstValueFrom(api.setBedStatus(bed.id, 'BLOCKED', 'Repair'));
    expect(blocked).toMatchObject({ status: 'BLOCKED', statusReason: 'Repair' });
    const back = await firstValueFrom(api.setBedStatus(bed.id, 'AVAILABLE'));
    expect(back).toMatchObject({ status: 'AVAILABLE', statusReason: null });
  });

  it('rejects a status the screen may not set', async () => {
    const { api, bed } = await setUp();
    await expect(firstValueFrom(api.setBedStatus(bed.id, 'OCCUPIED'))).rejects.toThrow(
      new StructureError('status-not-allowed'),
    );
  });

  it('BR-TEN-01: ward and bed codes are unique within the tenant', async () => {
    const { api, room } = await setUp();
    await expect(
      firstValueFrom(
        api.addWard(FACILITY, { code: 'w-test', name: 'Copy', type: 'ICU', floor: '' }),
      ),
    ).rejects.toThrow(new StructureError('duplicate-code'));
    await expect(
      firstValueFrom(api.addBed(room.id, { code: 'B-201-1', bedType: 'ICU' })),
    ).rejects.toThrow(new StructureError('duplicate-code'));
  });

  it('rejects blank names and unknown parents', async () => {
    const api = new InMemoryOrganisationStructureApi();
    await expect(
      firstValueFrom(api.addWard(FACILITY, { code: 'W-2', name: ' ', type: 'ICU', floor: '' })),
    ).rejects.toThrow(new StructureError('no-name'));
    await expect(
      firstValueFrom(api.addRoom('missing', { number: '1', category: 'GENERAL' })),
    ).rejects.toThrow(new StructureError('not-found'));
  });
});

describe('TEN-S03 departments', () => {
  it('adds and edits departments per facility with kind, specialty and cost centre', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const added = await firstValueFrom(
      api.addDepartment(FACILITY, {
        code: 'D-TEST',
        name: 'Test medicine',
        kind: 'CLINICAL',
        specialty: 'General medicine',
        costCentre: 'CC-100',
      }),
    );
    const edited = await firstValueFrom(
      api.updateDepartment(added.id, { ...added, name: 'Internal medicine' }),
    );
    expect(edited.name).toBe('Internal medicine');
    expect(await firstValueFrom(api.departments(FACILITY))).toEqual([edited]);
    expect(await firstValueFrom(api.departments('other'))).toEqual([]);
  });

  it('BR-TEN-01: department codes are unique and fixed; names are required', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const base = {
      code: 'D-1',
      name: 'One',
      kind: 'ADMIN' as const,
      specialty: '',
      costCentre: '',
    };
    const added = await firstValueFrom(api.addDepartment(FACILITY, base));
    await expect(firstValueFrom(api.addDepartment(FACILITY, base))).rejects.toThrow(
      new StructureError('duplicate-code'),
    );
    await expect(
      firstValueFrom(api.updateDepartment(added.id, { ...added, name: '' })),
    ).rejects.toThrow(new StructureError('no-name'));
    const kept = await firstValueFrom(api.updateDepartment(added.id, { ...added, code: 'D-9' }));
    expect(kept.code).toBe('D-1');
    await expect(firstValueFrom(api.updateDepartment('missing', base))).rejects.toThrow(
      new StructureError('not-found'),
    );
  });
});
