import { Injectable } from '@angular/core';

/**
 * TEN-S03/S04 structure of a facility (data dictionary department_master, cost_centre_master,
 * ward_master, room_master, bed_master).
 */
export const DEPARTMENT_TYPES = ['CLINICAL', 'DIAGNOSTIC', 'SUPPORT', 'ADMIN'] as const;
export type DepartmentType = (typeof DEPARTMENT_TYPES)[number];

export const WARD_TYPES = [
  'GENERAL',
  'PRIVATE',
  'ICU',
  'NICU',
  'PICU',
  'HDU',
  'ISOLATION',
  'DAY_CARE',
  'ER_OBSERVATION',
  'LABOUR',
] as const;
export type WardType = (typeof WARD_TYPES)[number];
export const GENDER_RULES = ['ANY', 'MALE', 'FEMALE'] as const;
export type GenderRule = (typeof GENDER_RULES)[number];
/** GI-0016 Bed Class: room category and bed tariff class (renamed from Bed Type). */
export const BED_CLASSES = [
  'GENERAL',
  'SEMI_PRIVATE',
  'PRIVATE',
  'DELUXE',
  'SUITE',
  'ICU',
  'NICU',
  'PICU',
  'HDU',
  'DAY_CARE',
] as const;
export type BedClass = (typeof BED_CLASSES)[number];
/** Operational state only; occupancy lives in IPD. */
export type BedState = 'ACTIVE' | 'BLOCKED' | 'MAINTENANCE' | 'RETIRED';

export interface CostCentre {
  id: string;
  code: string;
  name: string;
}
export interface DepartmentInput {
  code: string;
  name: string;
  type: DepartmentType;
  specialty: string | null;
  costCentreId: string | null;
}
export interface Department extends DepartmentInput {
  id: string;
  facilityId: string;
  active: boolean;
}

export interface WardInput {
  code: string;
  name: string;
  type: WardType;
  genderRule: GenderRule;
  departmentId: string | null;
  floor: string | null;
  nursingStation: string | null;
}
export interface Ward extends WardInput {
  id: string;
  facilityId: string;
  active: boolean;
}
export interface RoomInput {
  roomNo: string;
  roomClass: BedClass;
  isolation: boolean;
}
export interface Room extends RoomInput {
  id: string;
  wardId: string;
}
export interface BedInput {
  bedNo: string;
  bedClass: BedClass;
  roomId: string | null;
}
export interface Bed extends BedInput {
  id: string;
  wardId: string;
  state: BedState;
  blockedReason: string | null;
}
export interface WardNode {
  ward: Ward;
  rooms: { room: Room; beds: Bed[] }[];
  /** Beds without a room. */
  beds: Bed[];
}

export type FieldErrors = Partial<Record<string, string>>;
export type StructureErrorCode = 'not-found' | 'duplicate-code' | 'invalid' | 'not-allowed';

export class OrganisationStructureError extends Error {
  constructor(
    readonly code: StructureErrorCode,
    readonly fields: FieldErrors = {},
  ) {
    super(code);
  }
}

/** Codes and numbers: letters, digits and hyphens, up to 20 (stored upper case). */
export const CODE = /^[A-Za-z0-9-]{1,20}$/;
export const CODE_TEXT = 'Use letters, digits and hyphens (up to 20)';

export function validateDepartment(input: DepartmentInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!CODE.test(input.code.trim())) errors['code'] = CODE_TEXT;
  if (!input.name.trim()) errors['name'] = 'Enter the department name';
  return errors;
}

export function validateWard(input: WardInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!CODE.test(input.code.trim())) errors['code'] = CODE_TEXT;
  if (!input.name.trim()) errors['name'] = 'Enter the ward name';
  return errors;
}

export const validateRoom = (input: RoomInput): FieldErrors =>
  CODE.test(input.roomNo.trim()) ? {} : { roomNo: CODE_TEXT };

export const validateBed = (input: BedInput): FieldErrors =>
  CODE.test(input.bedNo.trim()) ? {} : { bedNo: CODE_TEXT };

/**
 * BR-TEN-06: other bed status changes come from IPD events; the screen may only block a bed or put
 * it under maintenance (with a reason) and return it to ACTIVE. Retiring a bed (deactivation)
 * waits for the occupancy check (owner answer on CORE-006).
 */
export function canSetBedState(from: BedState, to: BedState): boolean {
  if (from === 'RETIRED' || to === 'RETIRED' || from === to) return false;
  return to !== 'ACTIVE' || from === 'BLOCKED' || from === 'MAINTENANCE';
}

/** Port for TEN-S03/S04; WEB-005 provides the HTTP adapter from the organisation service. */
export abstract class OrganisationStructureApi {
  abstract departments(facilityId: string): Promise<Department[]>;
  abstract costCentres(facilityId: string): Promise<CostCentre[]>;
  abstract addDepartment(facilityId: string, input: DepartmentInput): Promise<Department>;
  /** The code never changes on edit (BR-TEN-01). */
  abstract updateDepartment(id: string, input: DepartmentInput): Promise<Department>;
  /** Wards of the facility with their rooms and beds. */
  abstract wardTree(facilityId: string): Promise<WardNode[]>;
  abstract addWard(facilityId: string, input: WardInput): Promise<Ward>;
  /** Ward codes, room and bed numbers never change on edit (BR-TEN-01). */
  abstract updateWard(id: string, input: WardInput): Promise<Ward>;
  abstract addRoom(wardId: string, input: RoomInput): Promise<Room>;
  abstract updateRoom(id: string, input: RoomInput): Promise<Room>;
  abstract addBed(wardId: string, input: BedInput): Promise<Bed>;
  abstract updateBed(id: string, input: BedInput): Promise<Bed>;
  /** BR-TEN-06; a reason is required for BLOCKED and MAINTENANCE. */
  abstract setBedState(id: string, state: BedState, reason?: string): Promise<Bed>;
}

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';

export const invalid = (errors: FieldErrors) => {
  if (Object.keys(errors).length) throw new OrganisationStructureError('invalid', errors);
};
export const copy = <T>(value: T): T => structuredClone(value);
export function find<T extends { id: string }>(list: T[], id: string): T {
  const found = list.find((item) => item.id === id);
  if (!found) throw new OrganisationStructureError('not-found');
  return found;
}

const seed = (id: string, facilityId: string, code: string, name: string, cc: string) => ({
  id,
  facilityId,
  code,
  name,
  type: 'CLINICAL' as const,
  specialty: null,
  costCentreId: cc,
  active: true,
});

/** Synthetic data only; facility ids match the session mock. */
@Injectable()
export class InMemoryOrganisationStructureApi extends OrganisationStructureApi {
  protected readonly centres = new Map<string, CostCentre[]>([
    [MAIN, [{ id: 'cc-main-1', code: 'CC-100', name: 'Medicine' }]],
    [CITY, [{ id: 'cc-city-1', code: 'CC-200', name: 'Outpatients' }]],
  ]);
  protected readonly depts: Department[] = [
    seed('dep-main-1', MAIN, 'GEN-MED', 'General Medicine', 'cc-main-1'),
    seed('dep-city-1', CITY, 'OPD', 'Outpatients', 'cc-city-1'),
  ];

  protected readonly wards: Ward[] = [
    {
      id: 'ward-main-1',
      facilityId: MAIN,
      code: 'GW-1',
      name: 'General Ward 1',
      type: 'GENERAL',
      genderRule: 'ANY',
      departmentId: 'dep-main-1',
      floor: '1',
      nursingStation: 'NS-1',
      active: true,
    },
  ];
  protected readonly rooms: Room[] = [
    {
      id: 'room-main-1',
      wardId: 'ward-main-1',
      roomNo: '101',
      roomClass: 'GENERAL',
      isolation: false,
    },
  ];
  protected readonly beds: Bed[] = [
    {
      id: 'bed-main-1',
      wardId: 'ward-main-1',
      roomId: 'room-main-1',
      bedNo: '101-A',
      bedClass: 'GENERAL',
      state: 'ACTIVE',
      blockedReason: null,
    },
  ];

  async departments(facilityId: string) {
    return copy(this.depts.filter((d) => d.facilityId === facilityId));
  }

  async costCentres(facilityId: string) {
    return copy(this.centres.get(facilityId) ?? []);
  }

  async addDepartment(facilityId: string, input: DepartmentInput) {
    const code = this.checkDepartment(facilityId, input);
    if (this.depts.some((d) => d.facilityId === facilityId && d.code === code)) {
      throw new OrganisationStructureError('duplicate-code');
    }
    const id = crypto.randomUUID();
    const added: Department = { ...this.clean(input), id, facilityId, code, active: true };
    this.depts.push(added);
    return copy(added);
  }

  async updateDepartment(id: string, input: DepartmentInput) {
    const target = find(this.depts, id);
    this.checkDepartment(target.facilityId, { ...input, code: target.code });
    Object.assign(target, this.clean(input), { code: target.code });
    return copy(target);
  }

  async wardTree(facilityId: string): Promise<WardNode[]> {
    const beds = (where: (bed: Bed) => boolean) => copy(this.beds.filter(where));
    return this.wards
      .filter((w) => w.facilityId === facilityId)
      .map((ward) => ({
        ward: copy(ward),
        rooms: this.rooms
          .filter((r) => r.wardId === ward.id)
          .map((room) => ({ room: copy(room), beds: beds((b) => b.roomId === room.id) })),
        beds: beds((b) => b.wardId === ward.id && !b.roomId),
      }));
  }

  async addWard(facilityId: string, input: WardInput) {
    const code = this.checkWard(facilityId, input);
    this.unique(this.wards.some((w) => w.facilityId === facilityId && w.code === code));
    const id = crypto.randomUUID();
    const added: Ward = { ...this.cleanWard(input), id, facilityId, code, active: true };
    this.wards.push(added);
    return copy(added);
  }

  async updateWard(id: string, input: WardInput) {
    const target = find(this.wards, id);
    this.checkWard(target.facilityId, { ...input, code: target.code });
    Object.assign(target, this.cleanWard(input), { code: target.code });
    return copy(target);
  }

  async addRoom(wardId: string, input: RoomInput) {
    find(this.wards, wardId);
    invalid(validateRoom(input));
    const roomNo = input.roomNo.trim().toUpperCase();
    this.unique(this.rooms.some((r) => r.wardId === wardId && r.roomNo === roomNo));
    const added: Room = { ...input, id: crypto.randomUUID(), wardId, roomNo };
    this.rooms.push(added);
    return copy(added);
  }

  async updateRoom(id: string, input: RoomInput) {
    const target = find(this.rooms, id);
    Object.assign(target, { roomClass: input.roomClass, isolation: input.isolation });
    return copy(target);
  }

  async addBed(wardId: string, input: BedInput) {
    find(this.wards, wardId);
    this.checkBed(wardId, input);
    const bedNo = input.bedNo.trim().toUpperCase();
    this.unique(this.beds.some((b) => b.wardId === wardId && b.bedNo === bedNo));
    const id = crypto.randomUUID();
    const added: Bed = { ...input, id, wardId, bedNo, state: 'ACTIVE', blockedReason: null };
    this.beds.push(added);
    return copy(added);
  }

  async updateBed(id: string, input: BedInput) {
    const target = find(this.beds, id);
    this.checkBed(target.wardId, { ...input, bedNo: target.bedNo });
    Object.assign(target, { bedClass: input.bedClass, roomId: input.roomId || null });
    return copy(target);
  }

  async setBedState(id: string, state: BedState, reason?: string) {
    const target = find(this.beds, id);
    if (!canSetBedState(target.state, state)) throw new OrganisationStructureError('not-allowed');
    const text = reason?.trim() ?? '';
    if (state !== 'ACTIVE' && (!text || text.length > 200)) {
      invalid({ blockedReason: 'Enter a reason (up to 200 characters)' });
    }
    Object.assign(target, { state, blockedReason: state === 'ACTIVE' ? null : text });
    return copy(target);
  }

  private unique(taken: boolean) {
    if (taken) throw new OrganisationStructureError('duplicate-code');
  }

  private checkWard(facilityId: string, input: WardInput) {
    // The facility must exist whether or not a department is chosen.
    if (!this.centres.has(facilityId)) throw new OrganisationStructureError('not-found');
    const errors = validateWard(input);
    const own = (d: Department) => d.id === input.departmentId && d.facilityId === facilityId;
    if (input.departmentId && !this.depts.some(own)) {
      errors['departmentId'] = 'Choose a department of this facility';
    }
    invalid(errors);
    return input.code.trim().toUpperCase();
  }

  private checkBed(wardId: string, input: BedInput) {
    const errors = validateBed(input);
    if (input.roomId && !this.rooms.some((r) => r.id === input.roomId && r.wardId === wardId)) {
      errors['roomId'] = 'Choose a room of this ward';
    }
    invalid(errors);
  }

  private cleanWard(input: WardInput) {
    const { name, departmentId, floor, nursingStation } = input;
    return {
      ...input,
      name: name.trim(),
      departmentId: departmentId || null,
      floor: floor?.trim() || null,
      nursingStation: nursingStation?.trim() || null,
    };
  }

  private checkDepartment(facilityId: string, input: DepartmentInput) {
    // The facility must exist whether or not a cost centre is chosen.
    const centres = this.centres.get(facilityId);
    if (!centres) throw new OrganisationStructureError('not-found');
    const errors = validateDepartment(input);
    if (input.costCentreId && !centres.some((c) => c.id === input.costCentreId)) {
      errors['costCentreId'] = 'Choose a cost centre of this facility';
    }
    invalid(errors);
    return input.code.trim().toUpperCase();
  }

  private clean(input: DepartmentInput) {
    const { name, specialty, costCentreId } = input;
    return {
      ...input,
      name: name.trim(),
      specialty: specialty || null,
      costCentreId: costCentreId || null,
    };
  }
}
