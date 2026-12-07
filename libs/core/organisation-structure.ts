import { Injectable } from '@angular/core';

/**
 * TEN-S03/S04: departments, wards, rooms and beds per facility (data dictionary
 * department_master, cost_centre_master, ward_master, room_master, bed_master).
 */
export type DepartmentType = 'CLINICAL' | 'DIAGNOSTIC' | 'SUPPORT' | 'ADMIN';
export type WardType =
  | 'GENERAL'
  | 'PRIVATE'
  | 'ICU'
  | 'NICU'
  | 'PICU'
  | 'HDU'
  | 'ISOLATION'
  | 'DAY_CARE'
  | 'ER_OBSERVATION'
  | 'LABOUR';
export type GenderRule = 'MALE' | 'FEMALE' | 'ANY';
/** Global Indicator GI-0016 Bed Class: room category and bed tariff class. */
export type BedClass =
  | 'GENERAL'
  | 'SEMI_PRIVATE'
  | 'PRIVATE'
  | 'DELUXE'
  | 'SUITE'
  | 'ICU'
  | 'NICU'
  | 'PICU'
  | 'HDU'
  | 'DAY_CARE';
/** Operational state only; occupancy belongs to IPD. */
export type BedState = 'ACTIVE' | 'BLOCKED' | 'MAINTENANCE' | 'RETIRED';

export const DEPARTMENT_TYPES: readonly DepartmentType[] = [
  'CLINICAL',
  'DIAGNOSTIC',
  'SUPPORT',
  'ADMIN',
];
export const WARD_TYPES: readonly WardType[] = [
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
];
export const BED_CLASSES: readonly BedClass[] = [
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
];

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

const CODE = /^[A-Za-z0-9-]{1,20}$/;
const CODE_TEXT = 'Use letters, digits and hyphens (up to 20)';
const blank = (value: string | null | undefined) => !value?.trim();

export function validateDepartment(input: DepartmentInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!CODE.test(input.code.trim())) errors['code'] = CODE_TEXT;
  if (blank(input.name)) errors['name'] = 'Enter the department name';
  return errors;
}

export function validateWard(input: WardInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!CODE.test(input.code.trim())) errors['code'] = CODE_TEXT;
  if (blank(input.name)) errors['name'] = 'Enter the ward name';
  return errors;
}

export function validateRoom(input: RoomInput): FieldErrors {
  return CODE.test(input.roomNo.trim()) ? {} : { roomNo: CODE_TEXT };
}

export function validateBed(input: BedInput): FieldErrors {
  return CODE.test(input.bedNo.trim()) ? {} : { bedNo: CODE_TEXT };
}

/**
 * BR-TEN-06: other bed status changes come from IPD events; the screen may only block a bed or put
 * it under maintenance (with a reason) and return it to ACTIVE. Retiring a bed (deactivation)
 * waits for the occupancy check (owner answer on CORE-006).
 */
export function canSetBedState(from: BedState, to: BedState): boolean {
  if (from === 'RETIRED' || to === 'RETIRED' || from === to) return false;
  return to === 'ACTIVE' ? from === 'BLOCKED' || from === 'MAINTENANCE' : true;
}

/** Port for TEN-S03/S04; WEB-005 provides the HTTP adapter from the organisation service. */
export abstract class OrganisationStructureApi {
  abstract departments(facilityId: string): Promise<Department[]>;
  abstract costCentres(facilityId: string): Promise<CostCentre[]>;
  abstract addDepartment(facilityId: string, input: DepartmentInput): Promise<Department>;
  /** Codes never change on edit (BR-TEN-01). */
  abstract updateDepartment(id: string, input: DepartmentInput): Promise<Department>;
  abstract wardTree(facilityId: string): Promise<WardNode[]>;
  abstract addWard(facilityId: string, input: WardInput): Promise<Ward>;
  abstract updateWard(id: string, input: WardInput): Promise<Ward>;
  abstract addRoom(wardId: string, input: RoomInput): Promise<Room>;
  abstract updateRoom(id: string, input: RoomInput): Promise<Room>;
  abstract addBed(wardId: string, input: BedInput): Promise<Bed>;
  abstract updateBed(id: string, input: BedInput): Promise<Bed>;
  abstract setBedState(id: string, state: BedState, reason?: string): Promise<Bed>;
}

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';
const invalid = (errors: FieldErrors) => {
  if (Object.keys(errors).length) throw new OrganisationStructureError('invalid', errors);
};
const copy = <T>(value: T): T => structuredClone(value);

/** Synthetic data only; facility ids match the session mock. */
@Injectable()
export class InMemoryOrganisationStructureApi extends OrganisationStructureApi {
  private readonly centres = new Map<string, CostCentre[]>([
    [MAIN, [{ id: 'cc-main-1', code: 'CC-100', name: 'Medicine' }]],
    [CITY, [{ id: 'cc-city-1', code: 'CC-200', name: 'Outpatients' }]],
  ]);
  private readonly depts: Department[] = [
    {
      id: 'dep-main-1',
      facilityId: MAIN,
      code: 'GEN-MED',
      name: 'General Medicine',
      type: 'CLINICAL',
      specialty: 'GENERAL_MEDICINE',
      costCentreId: 'cc-main-1',
      active: true,
    },
    {
      id: 'dep-city-1',
      facilityId: CITY,
      code: 'OPD',
      name: 'Outpatients',
      type: 'CLINICAL',
      specialty: null,
      costCentreId: 'cc-city-1',
      active: true,
    },
  ];
  private readonly wards: Ward[] = [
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
  private readonly rooms: Room[] = [
    {
      id: 'room-main-1',
      wardId: 'ward-main-1',
      roomNo: '101',
      roomClass: 'GENERAL',
      isolation: false,
    },
  ];
  private readonly beds: Bed[] = [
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
    if (this.depts.some((d) => d.facilityId === facilityId && d.code === code))
      throw new OrganisationStructureError('duplicate-code');
    const added: Department = {
      ...this.cleanDepartment(input),
      id: crypto.randomUUID(),
      facilityId,
      code,
      active: true,
    };
    this.depts.push(added);
    return copy(added);
  }

  async updateDepartment(id: string, input: DepartmentInput) {
    const target = this.find(this.depts, id);
    this.checkDepartment(target.facilityId, { ...input, code: target.code });
    Object.assign(target, this.cleanDepartment(input), { code: target.code });
    return copy(target);
  }

  async wardTree(facilityId: string) {
    return this.wards
      .filter((w) => w.facilityId === facilityId)
      .map<WardNode>((ward) => ({
        ward: copy(ward),
        rooms: this.rooms
          .filter((r) => r.wardId === ward.id)
          .map((room) => ({
            room: copy(room),
            beds: copy(this.beds.filter((b) => b.roomId === room.id)),
          })),
        beds: copy(this.beds.filter((b) => b.wardId === ward.id && !b.roomId)),
      }));
  }

  async addWard(facilityId: string, input: WardInput) {
    const code = this.checkWard(facilityId, input);
    if (this.wards.some((w) => w.facilityId === facilityId && w.code === code))
      throw new OrganisationStructureError('duplicate-code');
    const added: Ward = {
      ...this.cleanWard(input),
      id: crypto.randomUUID(),
      facilityId,
      code,
      active: true,
    };
    this.wards.push(added);
    return copy(added);
  }

  async updateWard(id: string, input: WardInput) {
    const target = this.find(this.wards, id);
    this.checkWard(target.facilityId, { ...input, code: target.code });
    Object.assign(target, this.cleanWard(input), { code: target.code });
    return copy(target);
  }

  async addRoom(wardId: string, input: RoomInput) {
    this.find(this.wards, wardId);
    invalid(validateRoom(input));
    const roomNo = input.roomNo.trim().toUpperCase();
    if (this.rooms.some((r) => r.wardId === wardId && r.roomNo === roomNo))
      throw new OrganisationStructureError('duplicate-code');
    const added: Room = { ...input, id: crypto.randomUUID(), wardId, roomNo };
    this.rooms.push(added);
    return copy(added);
  }

  async updateRoom(id: string, input: RoomInput) {
    const target = this.find(this.rooms, id);
    Object.assign(target, { roomClass: input.roomClass, isolation: input.isolation });
    return copy(target);
  }

  async addBed(wardId: string, input: BedInput) {
    this.find(this.wards, wardId);
    this.checkBed(wardId, input);
    const bedNo = input.bedNo.trim().toUpperCase();
    if (this.beds.some((b) => b.wardId === wardId && b.bedNo === bedNo))
      throw new OrganisationStructureError('duplicate-code');
    const added: Bed = {
      ...input,
      id: crypto.randomUUID(),
      wardId,
      bedNo,
      state: 'ACTIVE',
      blockedReason: null,
    };
    this.beds.push(added);
    return copy(added);
  }

  async updateBed(id: string, input: BedInput) {
    const target = this.find(this.beds, id);
    this.checkBed(target.wardId, { ...input, bedNo: target.bedNo });
    Object.assign(target, { bedClass: input.bedClass, roomId: input.roomId });
    return copy(target);
  }

  async setBedState(id: string, state: BedState, reason?: string) {
    const target = this.find(this.beds, id);
    if (!canSetBedState(target.state, state)) throw new OrganisationStructureError('not-allowed');
    const text = reason?.trim() ?? '';
    if (state !== 'ACTIVE' && (!text || text.length > 200)) {
      invalid({ blockedReason: 'Enter a reason (up to 200 characters)' });
    }
    Object.assign(target, { state, blockedReason: state === 'ACTIVE' ? null : text });
    return copy(target);
  }

  private checkDepartment(facilityId: string, input: DepartmentInput) {
    const errors = validateDepartment(input);
    const centres = this.centres.get(facilityId) ?? [];
    if (input.costCentreId && !centres.some((c) => c.id === input.costCentreId)) {
      errors['costCentreId'] = 'Choose a cost centre of this facility';
    }
    invalid(errors);
    return input.code.trim().toUpperCase();
  }

  private checkWard(facilityId: string, input: WardInput) {
    const errors = validateWard(input);
    if (
      input.departmentId &&
      !this.depts.some((d) => d.id === input.departmentId && d.facilityId === facilityId)
    ) {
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

  private cleanDepartment(input: DepartmentInput) {
    return {
      ...input,
      name: input.name.trim(),
      specialty: input.specialty || null,
      costCentreId: input.costCentreId || null,
    };
  }

  private cleanWard(input: WardInput) {
    return {
      ...input,
      name: input.name.trim(),
      departmentId: input.departmentId || null,
      floor: input.floor?.trim() || null,
      nursingStation: input.nursingStation?.trim() || null,
    };
  }

  private find<T extends { id: string }>(list: T[], id: string): T {
    const found = list.find((item) => item.id === id);
    if (!found) throw new OrganisationStructureError('not-found');
    return found;
  }
}
