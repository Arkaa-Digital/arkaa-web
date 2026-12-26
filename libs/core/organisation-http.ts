import type { HttpClient } from '@angular/common/http';
import { firstValueFrom, fromEvent, takeUntil } from 'rxjs';
import { AppError } from './http-errors';
import {
  type FacilityRecord,
  type FacilityType,
  type NewFacility,
  OrganisationApi,
  OrganisationError,
  type ProfileInput,
  type TenantProfile,
} from './organisation';

/** One HTTP exchange; the caller adds auth, tenant, trace and Idempotency-Key headers. */
export interface HttpCall {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  url: string;
  body?: unknown;
  headers?: Record<string, string>;
  /** Cancels the request, for example the Cancel of an export (the call then rejects). */
  signal?: AbortSignal;
}

export interface HttpReply {
  status: number;
  body: unknown;
  etag?: string | null;
}

export type HttpSend = (call: HttpCall) => Promise<HttpReply>;

/**
 * One list page read for an export (WEB-036, CORE-049): the export id registered with the audit
 * service goes as `X-Export-Id`, so the serving service checks it and records the ids it returns.
 * The shape matches the CRUD template's export source (`ExportPageQuery`).
 */
export interface ExportPageRequest {
  exportId: string;
  cursor: string | null;
  text?: string;
  limit?: number;
  signal?: AbortSignal;
}

export interface ExportPage<T> {
  rows: T[];
  nextCursor: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for an export id the services accept; anything else is refused before any call. */
export function isExportId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** The request of one export page: the export id header and the Cancel signal. */
export function exportCall(url: string, request: ExportPageRequest): HttpCall {
  return {
    method: 'GET',
    url,
    headers: { 'X-Export-Id': request.exportId },
    ...(request.signal ? { signal: request.signal } : {}),
  };
}

function aborted(): DOMException {
  return new DOMException('The request was cancelled.', 'AbortError');
}

/**
 * Fields the screens keep that CORE-006 does not store yet (tenant default time zone, billing
 * GSTIN, HFR id, NABH status): read back when the platform returns them, otherwise these defaults.
 */
const DEFAULT_TIMEZONE = 'Asia/Kolkata';

type Json = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const optional = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : null;

function toProfile(body: Json): TenantProfile {
  const contact = (body['primaryContact'] ?? {}) as Json;
  return {
    code: text(body['code']),
    legalName: text(body['legalName']),
    displayName: text(body['displayName']),
    defaultTimezone: text(body['defaultTimezone']) || DEFAULT_TIMEZONE,
    billingGstin: optional(body['billingGstin']),
    contact: {
      name: text(contact['name']),
      designation: text(contact['designation']),
      mobile: text(contact['mobile']),
      email: text(contact['email']),
    },
  };
}

function toFacility(body: Json): FacilityRecord {
  return {
    id: text(body['id']),
    code: text(body['code']),
    name: text(body['name']),
    type: text(body['type']) as FacilityType,
    stateCode: text(body['stateCode']),
    timezone: text(body['timezone']),
    hfrId: optional(body['hfrId']),
    nabhStatus: (optional(body['nabhStatus']) ?? 'NONE') as FacilityRecord['nabhStatus'],
    gstin: optional(body['gstin']),
    active: body['status'] !== 'INACTIVE',
    inactiveFrom: optional(body['inactiveFrom']),
  };
}

/**
 * CORE-006 requires an address object and a valid zone id; the screens have no address field yet,
 * so the stored address is sent back unchanged (an empty object for a new facility), and an empty
 * time zone means the tenant default. Codes are upper case in the service.
 */
function facilityBody(input: NewFacility, address: Json, tenantTimezone: string): Json {
  return {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    type: input.type,
    address,
    stateCode: input.stateCode,
    timezone: input.timezone || tenantTimezone,
    gstin: input.gstin || null,
    hfrId: input.hfrId || null,
    nabhStatus: input.nabhStatus,
  };
}

const ERRORS: Partial<Record<number, OrganisationError['code']>> = {
  400: 'invalid',
  404: 'not-found',
  409: 'duplicate-code',
};

/**
 * TEN-S01/S02 against the organisation service (CORE-006, /api/organisation/v1). Optimistic
 * locking: every write sends If-Match with the record version this adapter last read.
 */
export class HttpOrganisationApi extends OrganisationApi {
  private profileVersion: number | null = null;
  private readonly versions = new Map<string, number>();
  private readonly addresses = new Map<string, Json>();
  private tenantTimezone = DEFAULT_TIMEZONE;

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(path: string): string {
    return `${this.apiBaseUrl}organisation/v1/${path}`;
  }

  private async call(call: HttpCall): Promise<Json> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return (reply.body ?? {}) as Json;
    const code = ERRORS[reply.status];
    if (code) throw new OrganisationError(code);
    throw new Error(`Organisation service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  private keepProfile(body: Json): TenantProfile {
    if (typeof body['version'] === 'number') this.profileVersion = body['version'];
    const profile = toProfile(body);
    this.tenantTimezone = profile.defaultTimezone;
    return profile;
  }

  private keepFacility(body: Json): FacilityRecord {
    const record = toFacility(body);
    if (typeof body['version'] === 'number') this.versions.set(record.id, body['version']);
    const address = body['address'];
    this.addresses.set(record.id, typeof address === 'object' && address ? (address as Json) : {});
    return record;
  }

  private static ifMatch(version: number | null | undefined): Record<string, string> {
    return version == null ? {} : { 'If-Match': `"${version}"` };
  }

  async profile(): Promise<TenantProfile> {
    return this.keepProfile(await this.call({ method: 'GET', url: this.url('profile') }));
  }

  async updateProfile(input: ProfileInput): Promise<TenantProfile> {
    if (this.profileVersion == null) await this.profile();
    const body = {
      legalName: input.legalName.trim(),
      displayName: input.displayName.trim(),
      primaryContact: { ...input.contact },
      defaultTimezone: input.defaultTimezone,
      billingGstin: input.billingGstin || null,
    };
    const headers = HttpOrganisationApi.ifMatch(this.profileVersion);
    return this.keepProfile(
      await this.call({ method: 'PUT', url: this.url('profile'), body, headers }),
    );
  }

  async facilities(): Promise<FacilityRecord[]> {
    const all: FacilityRecord[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      const page = await this.call({ method: 'GET', url: this.url(`facilities${query}`) });
      for (const item of (page['items'] ?? []) as Json[]) all.push(this.keepFacility(item));
      cursor = optional(page['nextCursor']);
    } while (cursor);
    return all;
  }

  /** One facility page of an export; a missing or malformed export id is refused before any call. */
  async exportFacilities(request: ExportPageRequest): Promise<ExportPage<FacilityRecord>> {
    if (!isExportId(request.exportId)) throw new Error('Export id missing or malformed');
    const params = new URLSearchParams();
    const search = (request.text ?? '').trim();
    if (search) params.set('search', search.slice(0, 200));
    if (request.cursor) params.set('cursor', request.cursor);
    const query = params.size ? `?${params}` : '';
    const page = await this.call(exportCall(this.url(`facilities${query}`), request));
    return {
      rows: ((page['items'] ?? []) as Json[]).map(toFacility),
      nextCursor: optional(page['nextCursor']),
    };
  }

  async addFacility(input: NewFacility): Promise<FacilityRecord> {
    const body = facilityBody(input, {}, this.tenantTimezone);
    return this.keepFacility(
      await this.call({ method: 'POST', url: this.url('facilities'), body }),
    );
  }

  async updateFacility(id: string, input: NewFacility): Promise<FacilityRecord> {
    const url = this.url(`facilities/${encodeURIComponent(id)}`);
    if (!this.versions.has(id)) this.keepFacility(await this.call({ method: 'GET', url }));
    const headers = HttpOrganisationApi.ifMatch(this.versions.get(id));
    return this.keepFacility(
      await this.call({
        method: 'PUT',
        url,
        body: facilityBody(input, this.addresses.get(id) ?? {}, this.tenantTimezone),
        headers,
      }),
    );
  }

  async deactivateFacility(id: string, from: string): Promise<FacilityRecord> {
    const url = this.url(`facilities/${encodeURIComponent(id)}/deactivation`);
    return this.keepFacility(
      await this.call({ method: 'PUT', url, body: { effectiveDate: from } }),
    );
  }
}

/** HttpSend over Angular's HttpClient, so the shell interceptors add auth and request headers. */
export function httpClientSend(http: HttpClient): HttpSend {
  return async (call) => {
    const signal = call.signal;
    if (signal?.aborted) throw aborted();
    try {
      const options = { headers: call.headers ?? {}, observe: 'response' as const };
      const body = call.body ?? null;
      const request =
        call.method === 'GET'
          ? http.get<unknown>(call.url, options)
          : call.method === 'POST'
            ? http.post<unknown>(call.url, body, options)
            : call.method === 'DELETE'
              ? http.delete<unknown>(call.url, options)
              : http.put<unknown>(call.url, body, options);
      const response = await firstValueFrom(
        signal ? request.pipe(takeUntil(fromEvent(signal, 'abort'))) : request,
      );
      return { status: response.status, body: response.body, etag: response.headers.get('ETag') };
    } catch (error) {
      if (signal?.aborted) throw aborted();
      if (error instanceof AppError && error.status > 0) {
        return { status: error.status, body: { code: error.code, errors: error.fieldErrors } };
      }
      throw error;
    }
  };
}
