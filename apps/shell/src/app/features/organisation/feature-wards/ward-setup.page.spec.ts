import { Injector, runInInjectionContext } from '@angular/core';
import {
  type Bed,
  InMemoryOrganisationStructureApi,
  OrganisationStructureApi,
  type Room,
  ShellSession,
  type Ward,
} from '@arkaa/core';
import { WardsStore } from '../data-access';
import { describe, expect, it, vi } from 'vitest';
import { CanSetBedStatePipe } from './can-set-bed-state.pipe';
import { WardSetup } from './ward-setup.page';

const canSet = new CanSetBedStatePipe();
const MAIN = '0190a000-0000-7000-8000-000000000001';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends WardSetup {
  readonly state = {
    tree: this.tree,
    form: this.form,
    title: this.title,
    drawerOpen: this.drawerOpen,
    drawerError: this.drawerError,
    fieldErrors: this.fieldErrors,
    message: this.message,
    ward: this.ward,
    room: this.room,
    bed: this.bed,
    wardRooms: this.wardRooms,
    wardForm: this.wardForm,
    bedForm: this.bedForm,
  };
  readonly act = {
    addWard: () => this.addWard(),
    editWard: (w: Ward) => this.editWard(w),
    addRoom: (id: string) => this.addRoom(id),
    editRoom: (r: Room) => this.editRoom(r),
    addBed: (id: string) => this.addBed(id),
    editBed: (b: Bed) => this.editBed(b),
    changeState: (b: Bed, s: 'BLOCKED' | 'MAINTENANCE') => this.changeState(b, s),
    activate: (b: Bed) => this.activate(b),
    patch: (change: Record<string, unknown>) => this.activeGroup().patchValue(change),
    save: () => this.save(),
  };
}

async function open() {
  const api = new InMemoryOrganisationStructureApi();
  const injector = Injector.create({
    providers: [
      { provide: OrganisationStructureApi, useValue: api },
      WardsStore,
      { provide: ShellSession, useValue: { facilities: { current: () => ({ id: MAIN }) } } },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.tree().length).toBeGreaterThan(0));
  return { api, screen };
}

const firstBed = (screen: Screen) => screen.state.tree()[0]!.rooms[0]!.beds[0]!;

describe('Ward, room and bed setup (TEN-S04)', () => {
  it('shows the ward, room and bed tree of the facility', async () => {
    const { screen } = await open();
    const node = screen.state.tree()[0]!;
    expect(node.ward.code).toBe('GW-1');
    expect(node.rooms[0]!.room.roomNo).toBe('101');
    expect(firstBed(screen).bedNo).toBe('101-A');
  });

  it('adds a ward, a room in it and a bed in that room', async () => {
    const { screen } = await open();
    screen.act.addWard();
    expect(screen.state.title()).toBe('Add ward');
    screen.act.patch({ code: 'icu-1', name: 'ICU One', type: 'ICU', departmentId: 'dep-main-1' });
    await screen.act.save();
    expect(screen.state.message()).toBe('Ward saved.');
    const ward = screen.state.tree().find((n) => n.ward.code === 'ICU-1')!.ward;

    screen.act.addRoom(ward.id);
    screen.act.patch({ roomNo: 'i1', roomClass: 'ICU', isolation: true });
    await screen.act.save();
    const room = screen.state.tree().find((n) => n.ward.id === ward.id)!.rooms[0]!.room;
    expect(room).toMatchObject({ roomNo: 'I1', isolation: true });

    screen.act.addBed(ward.id);
    expect(screen.state.wardRooms().map((r) => r.roomNo)).toEqual(['I1']);
    screen.act.patch({ bedNo: 'i1-a', bedClass: 'ICU', roomId: room.id });
    await screen.act.save();
    const node = screen.state.tree().find((n) => n.ward.id === ward.id)!;
    expect(node.rooms[0]!.beds[0]).toMatchObject({ bedNo: 'I1-A', state: 'ACTIVE' });
  });

  it('keeps codes and numbers on edit (BR-TEN-01)', async () => {
    const { screen } = await open();
    const node = screen.state.tree()[0]!;
    screen.act.editWard(node.ward);
    expect(screen.state.title()).toBe('Edit ward');
    expect(screen.state.ward().code).toBe('GW-1');
    screen.act.patch({ name: 'General Ward A' });
    await screen.act.save();
    screen.act.editRoom(node.rooms[0]!.room);
    expect(screen.state.room().roomNo).toBe('101');
    screen.act.patch({ isolation: true });
    await screen.act.save();
    screen.act.editBed(firstBed(screen));
    expect(screen.state.bed().bedNo).toBe('101-A');
    screen.act.patch({ bedClass: 'PRIVATE' });
    await screen.act.save();
    const after = screen.state.tree()[0]!;
    expect(after.ward).toMatchObject({ code: 'GW-1', name: 'General Ward A' });
    expect(after.rooms[0]!.room.isolation).toBe(true);
    expect(firstBed(screen)).toMatchObject({ bedNo: '101-A', bedClass: 'PRIVATE' });
  });

  it('shows validation errors and a duplicate code without saving', async () => {
    const { screen } = await open();
    screen.act.addWard();
    screen.act.patch({ code: '', name: '' });
    await screen.act.save();
    expect(screen.state.fieldErrors()).toEqual([
      'Use letters, digits and hyphens (up to 20)',
      'Enter the ward name',
    ]);
    screen.act.patch({ code: 'gw-1', name: 'Copy' });
    await screen.act.save();
    expect(screen.state.drawerError()).toBe('This code is already used in the facility');
    expect(screen.state.drawerOpen()).toBe(true);
  });

  it('blocks a bed only with a reason and returns it to active (BR-TEN-06)', async () => {
    const { api, screen } = await open();
    const bed = firstBed(screen);
    expect(canSet.transform(bed, 'BLOCKED')).toBe(true);
    expect(canSet.transform(bed, 'ACTIVE')).toBe(false);
    expect(canSet.transform(bed, 'RETIRED')).toBe(false);

    const set = vi.spyOn(api, 'setBedState');
    screen.act.changeState(bed, 'BLOCKED');
    expect(screen.state.title()).toBe('Block bed');
    await screen.act.save();
    expect(set).not.toHaveBeenCalled();
    expect(screen.state.fieldErrors()).toEqual(['Enter a reason (up to 200 characters)']);

    screen.act.patch({ reason: 'Broken rail' });
    await screen.act.save();
    expect(screen.state.message()).toBe('Bed 101-A is blocked.');
    expect(firstBed(screen)).toMatchObject({ state: 'BLOCKED', blockedReason: 'Broken rail' });

    await screen.act.activate(firstBed(screen));
    expect(screen.state.message()).toBe('Bed 101-A is active.');
    expect(firstBed(screen)).toMatchObject({ state: 'ACTIVE', blockedReason: null });
  });

  it('puts a bed under maintenance and reports a refused change', async () => {
    const { screen } = await open();
    screen.act.changeState(firstBed(screen), 'MAINTENANCE');
    expect(screen.state.title()).toBe('Maintenance for bed');
    screen.act.patch({ reason: 'Deep clean' });
    await screen.act.save();
    expect(screen.state.message()).toBe('Bed 101-A is under maintenance.');

    // A second "return to active" on an active bed is refused by the rule.
    await screen.act.activate(firstBed(screen));
    await screen.act.activate({ ...firstBed(screen), state: 'MAINTENANCE' });
    expect(screen.state.message()).toBe('This change is not allowed');
  });
  it('keeps each drawer in a typed reactive form, reset per record', async () => {
    const { screen } = await open();
    const bed = firstBed(screen);
    screen.act.editBed(bed);
    expect(screen.state.bedForm.getRawValue()).toEqual({
      bedNo: bed.bedNo,
      bedClass: bed.bedClass,
      roomId: bed.roomId,
    });
    screen.act.addWard();
    screen.act.patch({ floor: 'Second' });
    expect(screen.state.wardForm.controls.floor.value).toBe('Second');
    screen.act.addWard();
    expect(screen.state.ward().floor).toBeNull();
  });
});
