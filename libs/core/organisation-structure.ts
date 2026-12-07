import { Injectable } from '@angular/core';

/**
 * TEN-S03/S04 structure of a facility (data dictionary department_master, cost_centre_master;
 * ward_master, room_master and bed_master follow in WEB-020 part 2).
 */
export const DEPARTMENT_TYPES = ['CLINICAL', 'DIAGNOSTIC', 'SUPPORT', 'ADMIN'] as const;
export type DepartmentType = (typeof DEPARTMENT_TYPES)[number];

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

/** Port for TEN-S03/S04; WEB-005 provides the HTTP adapter from the organisation service. */
export abstract class OrganisationStructureApi {
  abstract departments(facilityId: string): Promise<Department[]>;
  abstract costCentres(facilityId: string): Promise<CostCentre[]>;
  abstract addDepartment(facilityId: string, input: DepartmentInput): Promise<Department>;
  /** The code never changes on edit (BR-TEN-01). */
  abstract updateDepartment(id: string, input: DepartmentInput): Promise<Department>;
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
