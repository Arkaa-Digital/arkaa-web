import { Observable, of, throwError } from 'rxjs';

/** TEN-S04 ward, room and bed setup (specs-1 TEN). */
export type WardType =
  'GENERAL' | 'PRIVATE' | 'ICU' | 'NICU' | 'HDU' | 'ISOLATION' | 'DAY_CARE' | 'EMERGENCY';
export type RoomCategory = 'GENERAL' | 'SEMI_PRIVATE' | 'PRIVATE' | 'SUITE';
export type BedType = 'NORMAL' | 'ICU' | 'CRADLE' | 'COUCH';
export type BedStatus =
  'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING' | 'BLOCKED' | 'MAINTENANCE';

export interface Bed {
  id: string;
  code: string;
  bedType: BedType;
  status: BedStatus;
  statusReason: string | null;
}

export interface Room {
  id: string;
  number: string;
  category: RoomCategory;
  /** The room category maps to the bed tariff class in billing. */
  tariffClass: RoomCategory;
  beds: Bed[];
}

export interface Ward {
  id: string;
  facilityId: string;
  code: string;
  name: string;
  type: WardType;
  floor: string;
  rooms: Room[];
}

export type DepartmentKind = 'CLINICAL' | 'SERVICE' | 'ADMIN';

/** TEN-S03 department with its cost-centre mapping. */
export interface Department {
  id: string;
  facilityId: string;
  code: string;
  name: string;
  kind: DepartmentKind;
  specialty: string;
  costCentre: string;
}

export type DepartmentInput = Pick<
  Department,
  'code' | 'name' | 'kind' | 'specialty' | 'costCentre'
>;
export type NewWard = Pick<Ward, 'code' | 'name' | 'type' | 'floor'>;
export type NewRoom = Pick<Room, 'number' | 'category'>;
export type NewBed = Pick<Bed, 'code' | 'bedType'>;

export type StructureErrorCode =
  'not-found' | 'no-name' | 'no-code' | 'duplicate-code' | 'no-reason' | 'status-not-allowed';

export class StructureError extends Error {
  constructor(readonly code: StructureErrorCode) {
    super(code);
  }
}

const SCREEN_SET: readonly BedStatus[] = ['BLOCKED', 'MAINTENANCE'];

/** BR-TEN-06: the screen sets only BLOCKED / MAINTENANCE and back to AVAILABLE; IPD owns the rest. */
export function canSetBedStatus(from: BedStatus, to: BedStatus): boolean {
  if (from === 'AVAILABLE') return SCREEN_SET.includes(to);
  return SCREEN_SET.includes(from) && to === 'AVAILABLE';
}

/** Port for TEN-S03/S04; WEB-005 provides the HTTP adapter from the organisation service. */
export abstract class OrganisationStructureApi {
  abstract departments(facilityId: string): Observable<Department[]>;
  abstract addDepartment(facilityId: string, department: DepartmentInput): Observable<Department>;
  /** The code is fixed once created (BR-TEN-01). */
  abstract updateDepartment(id: string, department: DepartmentInput): Observable<Department>;
  abstract tree(facilityId: string): Observable<Ward[]>;
  abstract addWard(facilityId: string, ward: NewWard): Observable<Ward>;
  abstract addRoom(wardId: string, room: NewRoom): Observable<Room>;
  abstract addBed(roomId: string, bed: NewBed): Observable<Bed>;
  abstract setBedStatus(bedId: string, status: BedStatus, reason?: string): Observable<Bed>;
}

/** Synthetic structure until the organisation service is available. */
export class InMemoryOrganisationStructureApi extends OrganisationStructureApi {
  private readonly wards: Ward[] = [];
  private readonly departmentList: Department[] = [];
  private sequence = 0;

  departments(facilityId: string): Observable<Department[]> {
    return of(
      structuredClone(this.departmentList.filter((item) => item.facilityId === facilityId)),
    );
  }

  addDepartment(facilityId: string, department: DepartmentInput): Observable<Department> {
    return this.run(() => {
      if (!department.name.trim()) throw new StructureError('no-name');
      this.checkCode(department.code);
      const created: Department = {
        ...department,
        code: department.code.trim(),
        id: this.id(),
        facilityId,
      };
      this.departmentList.push(created);
      return created;
    });
  }

  updateDepartment(id: string, department: DepartmentInput): Observable<Department> {
    return this.run(() => {
      const current = this.departmentList.find((item) => item.id === id);
      if (!current) throw new StructureError('not-found');
      if (!department.name.trim()) throw new StructureError('no-name');
      Object.assign(current, {
        name: department.name.trim(),
        kind: department.kind,
        specialty: department.specialty,
        costCentre: department.costCentre,
      });
      return current;
    });
  }

  tree(facilityId: string): Observable<Ward[]> {
    return of(structuredClone(this.wards.filter((ward) => ward.facilityId === facilityId)));
  }

  addWard(facilityId: string, ward: NewWard): Observable<Ward> {
    return this.run(() => {
      if (!ward.name.trim()) throw new StructureError('no-name');
      this.checkCode(ward.code);
      const created: Ward = {
        ...ward,
        code: ward.code.trim(),
        id: this.id(),
        facilityId,
        rooms: [],
      };
      this.wards.push(created);
      return created;
    });
  }

  addRoom(wardId: string, room: NewRoom): Observable<Room> {
    return this.run(() => {
      const ward = this.wards.find((item) => item.id === wardId);
      if (!ward) throw new StructureError('not-found');
      if (!room.number.trim()) throw new StructureError('no-name');
      const created: Room = { ...room, id: this.id(), tariffClass: room.category, beds: [] };
      ward.rooms.push(created);
      return created;
    });
  }

  addBed(roomId: string, bed: NewBed): Observable<Bed> {
    return this.run(() => {
      const room = this.rooms().find((item) => item.id === roomId);
      if (!room) throw new StructureError('not-found');
      this.checkCode(bed.code);
      const created: Bed = {
        ...bed,
        code: bed.code.trim(),
        id: this.id(),
        status: 'AVAILABLE',
        statusReason: null,
      };
      room.beds.push(created);
      return created;
    });
  }

  setBedStatus(bedId: string, status: BedStatus, reason = ''): Observable<Bed> {
    return this.run(() => {
      const bed = this.beds().find((item) => item.id === bedId);
      if (!bed) throw new StructureError('not-found');
      if (!canSetBedStatus(bed.status, status)) throw new StructureError('status-not-allowed');
      if (status !== 'AVAILABLE' && !reason.trim()) throw new StructureError('no-reason');
      bed.status = status;
      bed.statusReason = status === 'AVAILABLE' ? null : reason.trim();
      return bed;
    });
  }

  private run<T>(change: () => T): Observable<T> {
    try {
      return of(structuredClone(change()));
    } catch (error) {
      return throwError(() => error);
    }
  }

  /** BR-TEN-01: ward and bed codes are unique within the tenant (case-insensitive). */
  private checkCode(code: string): void {
    const wanted = code.trim().toUpperCase();
    if (!wanted) throw new StructureError('no-code');
    const used = [
      ...this.departmentList.map((department) => department.code),
      ...this.wards.map((ward) => ward.code),
      ...this.beds().map((bed) => bed.code),
    ];
    if (used.some((item) => item.toUpperCase() === wanted)) {
      throw new StructureError('duplicate-code');
    }
  }

  private rooms(): Room[] {
    return this.wards.flatMap((ward) => ward.rooms);
  }

  private beds(): Bed[] {
    return this.rooms().flatMap((room) => room.beds);
  }

  private id(): string {
    this.sequence += 1;
    return `0190a100-0000-7000-8000-${String(this.sequence).padStart(12, '0')}`;
  }
}
