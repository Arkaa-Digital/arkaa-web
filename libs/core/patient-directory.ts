import { type ImportPreview, previewImport } from './patient-import';

export type PatientGender = 'MALE' | 'FEMALE' | 'OTHER';
export type PatientTitle = 'MR' | 'MRS' | 'MS' | 'MASTER' | 'BABY' | 'DR';
export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED' | 'SEPARATED';
export interface PatientAddress {
  line: string | null;
  area: string | null;
  villageTown: string | null;
  district: string | null;
  state: string | null;
  pincode: string | null;
}
export type RelationType = 'S_O' | 'D_O' | 'W_O' | 'C_O';
export type BloodGroup =
  'A_POS' | 'A_NEG' | 'B_POS' | 'B_NEG' | 'AB_POS' | 'AB_NEG' | 'O_POS' | 'O_NEG';

/** What the Patients screens (DOC-007 12, 12c) read from the patient master (CORE-019). */
export interface PatientSummary {
  id: string;
  uhid: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  dateOfBirth: string | null;
  ageYears: number | null;
  gender: PatientGender;
  primaryMobile: string;
  bloodGroup: BloodGroup | null;
  registeredAt: string;
  active: boolean;
  /** VIP, medico-legal or restricted: never listed (owner-delegated decision, CORE-019). */
  restricted: boolean;
  allergy: boolean;
  emergency: boolean;
  /** Relation shown under the name in the patient selector (DOC-007 12e), such as S/O. */
  relationType?: RelationType | null;
  relationName?: string | null;
  /** Visits and dues for the patient selector; from the OPD and billing services once they exist. */
  lastVisitAt?: string | null;
  visitCount?: number;
  /** Outstanding dues in rupees; shown only to staff who can view bills. */
  duesRupees?: number | null;
}

/** Required fields of the Register patient drawer (DOC-007 12b, registration-screen.csv). */
export interface PatientRegistration {
  firstName: string;
  lastName: string | null;
  gender: PatientGender;
  dateOfBirth: string | null;
  ageYears: number | null;
  primaryMobile: string;
  email: string | null;
  bloodGroup: BloodGroup | null;
  /** Optional fields of the registration sheet; a title never sets the gender. */
  title?: PatientTitle | null;
  middleName?: string | null;
  maritalStatus?: MaritalStatus | null;
  relationType?: RelationType | null;
  relationName?: string | null;
  secondaryMobile?: string | null;
  guardianName?: string | null;
  address?: PatientAddress | null;
  nationality?: string | null;
  motherTongue?: string | null;
  occupation?: string | null;
  /** Free text that starts the allergy list in the clinical record. */
  allergies?: string | null;
  /** Design 12b checkbox; when false the permanent address is collected separately. */
  permanentAddressSameAsPresent?: boolean;
  /** Clinical flags of design 12b; VIP and medico-legal make the record restricted. */
  emergency?: boolean;
  medicoLegal?: boolean;
  vip?: boolean;
  /** A medico-legal case needs the patient photo and the medico-legal document (design 12b). */
  photoAttached?: boolean;
  medicoLegalDocumentAttached?: boolean;
  /** Set after the user saw the possible-duplicate notice and chose to register a new patient. */
  allowDuplicate?: boolean;
}

export type PatientDirectoryErrorCode =
  | 'first-name-required'
  | 'mobile-invalid'
  | 'age-required'
  | 'date-of-birth-future'
  | 'possible-duplicate'
  | 'medico-legal-evidence-required'
  /** Live patient service (WEB-029): data it does not keep yet is refused, never dropped. */
  | 'field-not-kept'
  | 'date-of-birth-required'
  | 'no-uhid-series'
  | 'not-allowed'
  | 'not-registered'
  | 'details-refused'
  | 'already-registered';

export class PatientDirectoryError extends Error {
  constructor(
    readonly code: PatientDirectoryErrorCode,
    /** For possible-duplicate: the listable patient with the same mobile number and first name. */
    readonly existing: PatientSummary | null = null,
  ) {
    super(code);
  }
}

/** One search of the Patients list (WEB-030), sent to the service as is. */
export interface PatientSearch {
  /** Name, UHID or mobile for ALL; a full UHID, mobile or ABHA number for the other types. */
  text?: string;
  searchType?: 'ALL' | 'UHID' | 'MOBILE' | 'ABHA_NUMBER';
  status?: 'ACTIVE' | 'INACTIVE';
  /** Registered at or after, ISO date-time. */
  from?: string;
  /** Registered before (exclusive), ISO date-time. */
  to?: string;
}

/**
 * The 14 digits of a typed ABHA number, dashes and spaces ignored, or null when it is not 14 digits
 * (PAT-102, AC-PAT1-09). Search is an exact match on all 14 digits; the number is never listed.
 */
export function abhaDigits(text: string): string | null {
  const digits = text.replace(/[\s-]/g, '');
  return /^\d{14}$/.test(digits) ? digits : null;
}

/** One page of listable patients, newest registration first. */
export interface PatientPage {
  items: PatientSummary[];
  nextCursor: string | null;
}

export const PATIENT_PAGE_SIZE = 25;

/** Port for the Patients screens; the HTTP adapter follows CORE-019. */
export abstract class PatientDirectoryApi {
  /**
   * One page of listable patients matching the search; restricted records excluded. Only the
   * page asked for is read, so the service audits only rows the user is shown.
   */
  abstract search(
    query: PatientSearch,
    cursor?: string | null,
    limit?: number,
  ): Promise<PatientPage>;
  /** Listable patients of the facility, newest registration first; restricted records excluded. */
  abstract list(): Promise<PatientSummary[]>;
  /** One listable patient, or null (restricted records are not returned here). */
  abstract get(id: string): Promise<PatientSummary | null>;
  abstract register(input: PatientRegistration): Promise<PatientSummary>;
  /** Registration fee of the facility in rupees from billing settings, or null when not set. */
  abstract registrationFee(): Promise<number | null>;
  /** Checks a CSV file for the selected facility (PAT-S07); nothing is stored. */
  abstract previewImport(text: string, fileName: string): Promise<ImportPreview>;
  /**
   * Imports the ready rows of a checked file for the selected facility. Duplicates are checked
   * again; no OPD visit, bill or fee is created. The service records the import in the audit log.
   */
  abstract importPatients(preview: ImportPreview): Promise<PatientImportResult>;
}

export interface PatientImportResult {
  imported: number;
  /** Ready rows that matched a patient registered since the file was checked. */
  skipped: number;
}

const days = (now: Date, n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();

/** A calendar date of birth that makes the patient `age` years old today, born a month ago. */
const bornYearsAgo = (now: Date, age: number) => {
  const d = new Date(now.getFullYear() - age, now.getMonth() - 1, 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function seed(now: Date): PatientSummary[] {
  const p = (
    uhid: string,
    firstName: string,
    lastName: string,
    email: string | null,
    ageYears: number,
    gender: PatientGender,
    primaryMobile: string,
    bloodGroup: BloodGroup | null,
    registeredDaysAgo: number,
    extra: Partial<PatientSummary> = {},
  ): PatientSummary => ({
    id: `p-${uhid}`,
    uhid,
    firstName,
    lastName,
    email,
    dateOfBirth: null,
    ageYears,
    gender,
    primaryMobile,
    bloodGroup,
    registeredAt: days(now, registeredDaysAgo),
    active: true,
    restricted: false,
    allergy: false,
    emergency: false,
    ...extra,
  });
  // Synthetic sample records only.
  return [
    p('100356', 'Arjun', 'Desai', 'arjun.d@mail.example', 61, 'MALE', '9800000021', 'B_POS', 1, {
      lastVisitAt: days(now, 1),
      visitCount: 1,
    }),
    p('100340', 'Sunita', 'Pawar', null, 29, 'FEMALE', '9700000008', 'O_POS', 2, { allergy: true }),
    p('100322', 'Imran', 'Shaikh', 'imran.s@mail.example', 58, 'MALE', '9900000043', 'A_NEG', 4, {
      dateOfBirth: bornYearsAgo(now, 58),
      relationType: 'S_O',
      relationName: 'Yusuf Shaikh',
      lastVisitAt: days(now, 4),
      visitCount: 3,
      duesRupees: 450,
    }),
    p('100311', 'Meera', 'Joshi', null, 35, 'FEMALE', '9000000017', null, 5, { emergency: true }),
    p('100245', 'Ravi', 'Kulkarni', 'ravi.k@mail.example', 42, 'MALE', '8800000065', 'AB_POS', 21, {
      active: false,
    }),
    {
      ...p('100200', 'Restricted', 'Record', null, 50, 'OTHER', '9000000000', null, 30),
      id: 'p-restricted',
      restricted: true,
    },
  ];
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Demo adapter until CORE-019 merges; dated from the demo start (provided with useFactory). */
export class InMemoryPatientDirectory extends PatientDirectoryApi {
  private readonly records: PatientSummary[];
  /** Demo ABHA numbers by patient id: searched, never listed (PAT-102). */
  private readonly abha = new Map<string, string>();

  constructor(private readonly now = new Date()) {
    super();
    this.records = seed(now);
    const imran = this.records.find((p) => p.uhid === '100322');
    if (imran) this.abha.set(imran.id, '91123456789012');
  }

  /** Demo billing setting until the billing settings service is wired. */
  async registrationFee(): Promise<number | null> {
    return 200;
  }

  async previewImport(text: string, fileName: string): Promise<ImportPreview> {
    return previewImport(text, fileName, this.records, this.now);
  }

  async importPatients(preview: ImportPreview): Promise<PatientImportResult> {
    let imported = 0;
    for (const row of preview.ready) {
      // Restricted records are never matched, so the skipped count never reveals them.
      const exists = this.records.some(
        (p) =>
          !p.restricted &&
          p.primaryMobile === row.primaryMobile &&
          sameName(p.firstName, row.firstName),
      );
      if (exists) continue;
      await this.register(row);
      imported++;
    }
    this.imports.push({ fileName: preview.fileName, imported, at: this.now.toISOString() });
    return { imported, skipped: preview.ready.length - imported };
  }

  /** Demo audit trail of imports: file name and row counts only. */
  readonly imports: { fileName: string; imported: number; at: string }[] = [];

  async search(
    query: PatientSearch,
    cursor: string | null = null,
    limit = PATIENT_PAGE_SIZE,
  ): Promise<PatientPage> {
    const term = query.text?.trim().toLowerCase() ?? '';
    const type = query.searchType ?? 'ALL';
    const found = (await this.list()).filter((p) => {
      if (query.status === 'ACTIVE' && !p.active) return false;
      if (query.status === 'INACTIVE' && p.active) return false;
      if (query.from && p.registeredAt < query.from) return false;
      if (query.to && p.registeredAt >= query.to) return false;
      if (type === 'ABHA_NUMBER') {
        const digits = abhaDigits(term);
        return digits !== null && this.abha.get(p.id) === digits;
      }
      if (!term) return true;
      if (type === 'UHID') return p.uhid.toLowerCase() === term;
      if (type === 'MOBILE') return p.primaryMobile === term;
      const name = [p.firstName, p.lastName].filter(Boolean).join(' ').toLowerCase();
      return name.includes(term) || p.uhid.toLowerCase() === term || p.primaryMobile === term;
    });
    const start = cursor ? Number(cursor) : 0;
    const end = start + limit;
    return {
      items: found.slice(start, end).map((p) => ({ ...p })),
      nextCursor: end < found.length ? String(end) : null,
    };
  }

  async list(): Promise<PatientSummary[]> {
    return this.records
      .filter((p) => !p.restricted)
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
  }

  async get(id: string): Promise<PatientSummary | null> {
    return this.records.find((p) => p.id === id && !p.restricted) ?? null;
  }

  async register(input: PatientRegistration): Promise<PatientSummary> {
    if (!input.firstName.trim()) throw new PatientDirectoryError('first-name-required');
    if (!/^\d{10}$/.test(input.primaryMobile)) throw new PatientDirectoryError('mobile-invalid');
    if (!input.dateOfBirth && input.ageYears === null)
      throw new PatientDirectoryError('age-required');
    if (input.dateOfBirth && new Date(input.dateOfBirth).getTime() > this.now.getTime())
      throw new PatientDirectoryError('date-of-birth-future');
    if (input.medicoLegal && !(input.photoAttached && input.medicoLegalDocumentAttached))
      throw new PatientDirectoryError('medico-legal-evidence-required');
    // Only records this user may see are matched, so the notice never reveals that a
    // restricted record exists.
    const existing = this.records.find(
      (p) =>
        !p.restricted &&
        p.primaryMobile === input.primaryMobile &&
        sameName(p.firstName, input.firstName),
    );
    if (existing && !input.allowDuplicate)
      throw new PatientDirectoryError('possible-duplicate', existing);
    const fields = { ...input };
    delete fields.allowDuplicate;
    delete fields.vip;
    delete fields.medicoLegal;
    delete fields.photoAttached;
    delete fields.medicoLegalDocumentAttached;
    const uhid = String(Math.max(...this.records.map((p) => Number(p.uhid))) + 1);
    const created: PatientSummary = {
      ...fields,
      firstName: input.firstName.trim(),
      id: `p-${uhid}`,
      uhid,
      registeredAt: this.now.toISOString(),
      active: true,
      // Owner-delegated decision (CORE-019): VIP and medico-legal records are never listed.
      restricted: Boolean(input.vip || input.medicoLegal),
      allergy: Boolean(input.allergies?.trim()),
      emergency: Boolean(input.emergency),
    };
    this.records.push(created);
    return created;
  }
}
