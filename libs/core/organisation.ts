import { Injectable } from '@angular/core';
import { localDate } from './local-date';

/** TEN: tenant profile and facilities (data dictionary tenant_master, facility_master). */
export type FacilityType = 'HOSPITAL' | 'CLINIC' | 'DAY_CARE' | 'LAB' | 'PHARMACY' | 'DIAGNOSTIC';
export type NabhStatus = 'NONE' | 'ENTRY_LEVEL' | 'ACCREDITED';

export const FACILITY_TYPES: readonly FacilityType[] = [
  'HOSPITAL',
  'CLINIC',
  'DAY_CARE',
  'LAB',
  'PHARMACY',
  'DIAGNOSTIC',
];

export interface Contact {
  name: string;
  designation: string;
  mobile: string;
  email: string;
}

export interface ProfileInput {
  legalName: string;
  displayName: string;
  defaultTimezone: string;
  contact: Contact;
  billingGstin: string | null;
}

export interface TenantProfile extends ProfileInput {
  /** Read-only after activation. */
  code: string;
}

export interface NewFacility {
  code: string;
  name: string;
  type: FacilityType;
  stateCode: string;
  /** Empty means the tenant's default time zone. */
  timezone: string;
  hfrId: string | null;
  nabhStatus: NabhStatus;
  /** Own GSTIN where registered separately (BR-TEN-05). */
  gstin: string | null;
}

export interface FacilityRecord extends NewFacility {
  id: string;
  active: boolean;
  inactiveFrom: string | null;
}

export type FieldErrors = Partial<Record<string, string>>;

export type OrganisationErrorCode = 'not-found' | 'duplicate-code' | 'invalid';

export class OrganisationError extends Error {
  constructor(
    readonly code: OrganisationErrorCode,
    readonly fields: FieldErrors = {},
  ) {
    super(code);
  }
}

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_TEXT = 'Enter a 15-character GSTIN, e.g. 00AAAAA0000A1Z0';
const blank = (value: string | null | undefined) => !value?.trim();

/** GSTIN format: state code, PAN, entity number, Z, check character. */
export const isGstin = (value: string) => GSTIN.test(value);

export function validateProfile(input: ProfileInput): FieldErrors {
  const errors: FieldErrors = {};
  if (blank(input.legalName)) errors['legalName'] = 'Enter the legal name';
  if (blank(input.displayName)) errors['displayName'] = 'Enter the display name';
  if (blank(input.defaultTimezone)) errors['defaultTimezone'] = 'Choose a time zone';
  if (blank(input.contact.name)) errors['contactName'] = 'Enter the contact name';
  if (!/^\d{10}$/.test(input.contact.mobile)) errors['mobile'] = 'Enter a 10-digit mobile number';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contact.email))
    errors['email'] = 'Enter a valid email address';
  if (input.billingGstin && !isGstin(input.billingGstin)) errors['billingGstin'] = GSTIN_TEXT;
  return errors;
}

export function validateFacility(input: NewFacility): FieldErrors {
  const errors: FieldErrors = {};
  if (!/^[A-Za-z0-9-]{1,20}$/.test(input.code.trim()))
    errors['code'] = 'Use letters, digits and hyphens (up to 20)';
  if (blank(input.name)) errors['name'] = 'Enter the facility name';
  if (blank(input.stateCode)) errors['stateCode'] = 'Choose a state';
  if (input.gstin && !isGstin(input.gstin)) errors['gstin'] = GSTIN_TEXT;
  return errors;
}

/** Port for TEN-S01/S02; WEB-005 provides the HTTP adapter from CORE-006. */
export abstract class OrganisationApi {
  abstract profile(): Promise<TenantProfile>;
  abstract updateProfile(input: ProfileInput): Promise<TenantProfile>;
  abstract facilities(): Promise<FacilityRecord[]>;
  abstract addFacility(input: NewFacility): Promise<FacilityRecord>;
  /** The code is never changed by an edit (BR-TEN-01). */
  abstract updateFacility(id: string, input: NewFacility): Promise<FacilityRecord>;
  /** No delete: deactivate with an effective date (BR-TEN-02). */
  abstract deactivateFacility(id: string, from: string): Promise<FacilityRecord>;
}

const facility = (id: string, code: string, name: string, type: FacilityType): FacilityRecord => ({
  id,
  code,
  name,
  type,
  stateCode: '29',
  timezone: 'Asia/Kolkata',
  hfrId: null,
  nabhStatus: 'NONE',
  gstin: null,
  active: true,
  inactiveFrom: null,
});

/**
 * BR-TEN-02: the facility's local calendar day; a facility without its own time zone inherits the
 * tenant default, so the screen and the adapter always agree on "today".
 */
export function facilityToday(
  facilityTimezone: string | null | undefined,
  tenantTimezone: string | null | undefined,
  now: Date = new Date(),
): string {
  return localDate(facilityTimezone || tenantTimezone, now);
}

/** Synthetic data only; ids match the session mock's facilities. */
@Injectable()
export class InMemoryOrganisationApi extends OrganisationApi {
  private tenant: TenantProfile = {
    code: 'DEMO',
    legalName: 'Demo Health Private Limited',
    displayName: 'Demo Health',
    defaultTimezone: 'Asia/Kolkata',
    contact: {
      name: 'Demo Admin',
      designation: 'Administrator',
      mobile: '9000000000',
      email: 'admin@example.test',
    },
    billingGstin: null,
  };
  private readonly list: FacilityRecord[] = [
    facility('0190a000-0000-7000-8000-000000000001', 'MAIN', 'Main Hospital', 'HOSPITAL'),
    facility('0190a000-0000-7000-8000-000000000002', 'CITY', 'City Clinic', 'CLINIC'),
  ];

  async profile() {
    return structuredClone(this.tenant);
  }

  async updateProfile(input: ProfileInput) {
    const errors = validateProfile(input);
    if (Object.keys(errors).length) throw new OrganisationError('invalid', errors);
    const { legalName, displayName, defaultTimezone, contact, billingGstin } = input;
    this.tenant = {
      code: this.tenant.code,
      legalName: legalName.trim(),
      displayName: displayName.trim(),
      defaultTimezone,
      contact: { ...contact },
      billingGstin: billingGstin || null,
    };
    return this.profile();
  }

  async facilities() {
    return this.list.map((f) => this.view(f));
  }

  async addFacility(input: NewFacility) {
    this.check(input);
    const code = input.code.trim().toUpperCase();
    if (this.list.some((f) => f.code === code)) throw new OrganisationError('duplicate-code');
    const added: FacilityRecord = {
      ...this.clean(input),
      id: crypto.randomUUID(),
      code,
      active: true,
      inactiveFrom: null,
    };
    this.list.push(added);
    return this.view(added);
  }

  async updateFacility(id: string, input: NewFacility) {
    const target = this.find(id);
    this.check({ ...input, code: target.code });
    Object.assign(target, this.clean(input), { code: target.code });
    return this.view(target);
  }

  async deactivateFacility(id: string, from: string) {
    const target = this.find(id);
    if (!isIsoDate(from)) {
      throw new OrganisationError('invalid', { inactiveFrom: 'Enter a valid effective date' });
    }
    target.inactiveFrom = from;
    return this.view(target);
  }

  /** Clock for the facility's local "today"; tests set a fixed time. */
  now: () => Date = () => new Date();

  /**
   * BR-TEN-02: a facility stays active until its effective date in its own time zone,
   * so a future date schedules the deactivation instead of applying it now.
   */
  private view(record: FacilityRecord): FacilityRecord {
    const today = facilityToday(record.timezone, this.tenant.defaultTimezone, this.now());
    const active = !record.inactiveFrom || record.inactiveFrom > today;
    return structuredClone({ ...record, active });
  }

  private check(input: NewFacility) {
    const errors = validateFacility(input);
    if (Object.keys(errors).length) throw new OrganisationError('invalid', errors);
  }

  private clean(input: NewFacility): NewFacility {
    return {
      ...input,
      name: input.name.trim(),
      timezone: input.timezone || this.tenant.defaultTimezone,
      hfrId: input.hfrId?.trim() || null,
      gstin: input.gstin || null,
    };
  }

  private find(id: string) {
    const found = this.list.find((f) => f.id === id);
    if (!found) throw new OrganisationError('not-found');
    return found;
  }
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: string | null | undefined): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
