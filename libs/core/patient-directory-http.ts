import {
  type ExportPage,
  type ExportPageRequest,
  type HttpCall,
  type HttpSend,
  isExportId,
} from './organisation-http';
import {
  abhaDigits,
  PATIENT_PAGE_SIZE,
  PatientDirectoryApi,
  PatientDirectoryError,
  type PatientGender,
  type PatientPage,
  type PatientSearch,
  type PatientRegistration,
  type PatientSummary,
} from './patient-directory';
import { PatientImportFileError, type ImportPreview } from './patient-import';

/**
 * PAT-S01, PAT-S05 and PAT-S06 on the patient service (CORE-019, CORE-037, CORE-038). The list
 * shows only patients visible at the facility; a new registration is not listed until it is
 * classified, but its registrar can open it. Mobile numbers arrive masked. Registration sends only
 * the fields the service keeps and refuses anything else rather than dropping it.
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 10;

/** Fields of the drawer the service keeps (CORE-037). */
const KEPT = new Set([
  'firstName',
  'lastName',
  'gender',
  'dateOfBirth',
  'ageYears',
  'primaryMobile',
]);

type Body = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function splitName(name: string): { firstName: string; lastName: string | null } {
  const [first, ...rest] = name.trim().split(/\s+/);
  return { firstName: first ?? '', lastName: rest.length ? rest.join(' ') : null };
}

const GENDERS: readonly PatientGender[] = ['MALE', 'FEMALE', 'OTHER'];
const gender = (value: unknown): PatientGender =>
  GENDERS.includes(value as PatientGender) ? (value as PatientGender) : 'OTHER';

function base(
  id: string,
  uhid: string,
  name: string,
  mobile: string,
  registeredAt: string,
): PatientSummary {
  return {
    id,
    uhid,
    ...splitName(name),
    email: null,
    dateOfBirth: null,
    ageYears: null,
    gender: 'OTHER',
    primaryMobile: mobile,
    bloodGroup: null,
    registeredAt,
    active: true,
    restricted: false,
    allergy: false,
    emergency: false,
  };
}

function fromRow(row: Body): PatientSummary {
  return {
    ...base(
      text(row['id']),
      text(row['uhid']),
      text(row['name']),
      text(row['mobile']),
      text(row['registered']),
    ),
    ageYears: typeof row['age'] === 'number' ? row['age'] : null,
    gender: gender(row['gender']),
    bloodGroup: (text(row['bloodGroup']) || null) as PatientSummary['bloodGroup'],
    active: row['status'] === 'ACTIVE',
    emergency: row['emergency'] === true,
  };
}

function fromDetails(body: Body): PatientSummary {
  return {
    ...base(
      text(body['id']),
      text(body['uhid']),
      text(body['name']),
      text(body['mobile']),
      text(body['registeredAt']),
    ),
    dateOfBirth: text(body['dateOfBirth']) || null,
    ageYears: typeof body['ageYears'] === 'number' ? body['ageYears'] : null,
    gender: gender(body['gender']),
    active: body['status'] === 'ACTIVE',
    emergency: body['emergency'] === true,
  };
}

/** True when a field the service does not keep holds something the user entered. */
/** Today's calendar date where the browser is, as YYYY-MM-DD. */
export function localDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function filled(key: string, value: unknown): boolean {
  // The duplicate confirmation is a step of the drawer, not patient data.
  if (key === 'allowDuplicate') return false;
  if (key === 'permanentAddressSameAsPresent') return value === false;
  return value !== null && value !== undefined && value !== false && value !== '';
}

export class HttpPatientDirectory extends PatientDirectoryApi {
  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(path = ''): string {
    return `${this.apiBaseUrl}v1/patients${path}`;
  }

  /** Key of the last registration request, reused when the same input is sent again. */
  private lastRegistration: { input: string; key: string } | null = null;

  private async call(call: HttpCall): Promise<{ status: number; body: Body }> {
    let reply;
    try {
      reply = await this.send(call);
    } catch {
      // Lost connection: the registration may or may not have been kept.
      if (call.method === 'POST' && call.url === this.url()) {
        throw new PatientDirectoryError('not-registered');
      }
      throw new Error(`Patient service unreachable for ${call.method} ${call.url}`);
    }
    const body = (reply.body ?? {}) as Body;
    if (reply.status >= 200 && reply.status < 300) return { status: reply.status, body };
    if (reply.status === 404 && call.method === 'GET') return { status: 404, body };
    if (reply.status === 403) throw new PatientDirectoryError('not-allowed');
    if (reply.status === 422 && body['code'] === 'UHID_SERIES_MISSING')
      throw new PatientDirectoryError('no-uhid-series');
    if (reply.status === 409 && body['code'] === 'PATIENT_DUPLICATE')
      throw new PatientDirectoryError('already-registered');
    if (call.method === 'POST' && call.url === this.url()) {
      // Any other refusal of a registration is shown in words, never left unexplained.
      throw new PatientDirectoryError(reply.status === 400 ? 'details-refused' : 'not-registered');
    }
    throw new Error(`Patient service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  async search(
    query: PatientSearch,
    cursor: string | null = null,
    limit = PATIENT_PAGE_SIZE,
  ): Promise<PatientPage> {
    const body = searchBody(query, cursor, limit);
    if (!body) return { items: [], nextCursor: null };
    const reply = await this.call({
      method: 'POST',
      url: this.url('/search'),
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body,
    });
    return page(reply.body);
  }

  /**
   * One page of an export (CORE-049): the search with `X-Export-Id` and the export's Cancel
   * signal, at most 100 patients a page; the service records the ids it returns under the export
   * id. A missing or malformed export id is refused before any call.
   */
  async exportPatients(
    request: PatientSearch & ExportPageRequest,
  ): Promise<ExportPage<PatientSummary>> {
    if (!isExportId(request.exportId)) throw new PatientDirectoryError('not-allowed');
    const body = searchBody(request, request.cursor, request.limit ?? PAGE_SIZE);
    if (!body) return { rows: [], nextCursor: null };
    const reply = await this.call({
      method: 'POST',
      url: this.url('/search'),
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Export-Id': request.exportId },
      body,
      ...(request.signal ? { signal: request.signal } : {}),
    });
    const { items, nextCursor } = page(reply.body);
    return { rows: items, nextCursor };
  }

  async list(): Promise<PatientSummary[]> {
    const patients: PatientSummary[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const { body } = await this.call({
        method: 'POST',
        url: this.url('/search'),
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { searchType: 'ALL', limit: PAGE_SIZE, cursor },
      });
      const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
      patients.push(...items.map(fromRow));
      cursor = typeof body['nextCursor'] === 'string' ? body['nextCursor'] : null;
      if (!cursor) break;
    }
    return patients;
  }

  async get(id: string): Promise<PatientSummary | null> {
    const { status, body } = await this.call({
      method: 'GET',
      url: this.url(`/${encodeURIComponent(id)}`),
    });
    return status === 404 ? null : fromDetails(body);
  }

  async register(input: PatientRegistration): Promise<PatientSummary> {
    for (const [key, value] of Object.entries(input)) {
      if (!KEPT.has(key) && filled(key, value)) throw new PatientDirectoryError('field-not-kept');
    }
    if (!input.dateOfBirth) throw new PatientDirectoryError('date-of-birth-required');
    const firstName = input.firstName.trim();
    if (!firstName) throw new PatientDirectoryError('first-name-required');
    if (!/^[6-9]\d{9}$/.test(input.primaryMobile))
      throw new PatientDirectoryError('mobile-invalid');
    if (input.dateOfBirth > localDate(new Date()))
      throw new PatientDirectoryError('date-of-birth-future');
    const request = {
      firstName,
      lastName: input.lastName?.trim() || null,
      gender: input.gender,
      mobile: input.primaryMobile,
      dateOfBirth: input.dateOfBirth,
    };
    // A retry of the same input after a lost answer must not register the patient twice.
    const sent = JSON.stringify(request);
    if (this.lastRegistration?.input !== sent) {
      this.lastRegistration = { input: sent, key: crypto.randomUUID() };
    }
    const { body } = await this.call({
      method: 'POST',
      url: this.url(),
      headers: { 'Idempotency-Key': this.lastRegistration.key },
      body: request,
    });
    // Kept only for retries of an unanswered request; a new registration gets a new key.
    this.lastRegistration = null;
    return {
      ...base(
        text(body['id']),
        text(body['uhid']),
        firstName,
        text(body['mobile']),
        new Date().toISOString(),
      ),
      lastName: input.lastName?.trim() || null,
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
    };
  }

  /** Billing settings are not wired yet; the drawer shows no fee. */
  async registrationFee(): Promise<number | null> {
    return null;
  }

  async previewImport(): Promise<ImportPreview> {
    throw new PatientImportFileError('Importing from a file is not available yet.');
  }

  async importPatients(): Promise<never> {
    throw new PatientImportFileError('Importing from a file is not available yet.');
  }
}

/** The search request body, or null when an ABHA search has no complete number. */
function searchBody(query: PatientSearch, cursor: string | null, limit: number): Body | null {
  const typed = query.text?.trim();
  const text = query.searchType === 'ABHA_NUMBER' ? abhaDigits(typed ?? '') : typed;
  if (query.searchType === 'ABHA_NUMBER' && !text) return null;
  return {
    searchType: query.searchType ?? 'ALL',
    limit: Math.min(Math.max(limit, 1), PAGE_SIZE),
    ...(text ? { query: text } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
    ...(cursor ? { cursor } : {}),
  };
}

function page(body: Body): PatientPage {
  const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
  return {
    items: items.map(fromRow),
    nextCursor: typeof body['nextCursor'] === 'string' ? body['nextCursor'] : null,
  };
}
