import { Injectable } from '@angular/core';
import type { TableQuery } from './table-query';

/** Which rows an export holds (audit contract `registerExport`, CORE-047). */
export type ExportScope = 'PAGE' | 'SELECTED' | 'ALL_MATCHING';
export type ExportFormat = 'CSV' | 'XLSX';

/** The screen an export comes from, as the audit service records it. */
export interface ExportScreen {
  /** Screen id, e.g. `admin.departments` (at most 60 characters). */
  screenId: string;
  /** Module code, e.g. `ORG` (at most 10 characters). */
  moduleCode: string;
  /** Record type, e.g. `Department` (at most 60 characters). */
  entityType: string;
}

/** `POST /api/v1/audit/exports` body: no row data, ever. */
export type ExportRegistration = ExportScreen & {
  scope: ExportScope;
  format: ExportFormat;
  filters: Record<string, string>;
} & ({ rowCount: number } | { expectedRowCount: number });

/**
 * Port to the audit service's export registration (standard 04 §7). Registration comes first: if
 * it fails, nothing is fetched and nothing downloads.
 */
export abstract class ExportAuditApi {
  abstract register(registration: ExportRegistration): Promise<{ exportId: string }>;
}

/** In-memory adapter for the gallery, tests and synthetic screens until WEB-037. */
@Injectable()
export class InMemoryExportAuditApi extends ExportAuditApi {
  readonly registered: (ExportRegistration & { exportId: string })[] = [];
  private next = 0;

  override async register(registration: ExportRegistration): Promise<{ exportId: string }> {
    const exportId = `00000000-0000-4000-8000-${String(++this.next).padStart(12, '0')}`;
    this.registered.push({ ...registration, exportId });
    return { exportId };
  }
}

/** Largest filters object the audit service takes, in bytes of JSON. */
export const EXPORT_FILTERS_MAX_BYTES = 4096;
/** Marker sent instead of the typed search text, which may hold a patient's name or number. */
export const REDACTED = '[redacted]';

/**
 * Filters recorded with an export: the search type, and the values only of filters the screen
 * names as recordable (codes such as a status); any other value, which may be typed text such as
 * a name or mobile number, is sent as `[redacted]`. The typed search text is never sent. Above 4096 bytes whole filters are dropped from the end and
 * `truncated: 'true'` is added.
 */
export function exportFilters(
  query: Pick<TableQuery, 'searchType' | 'text' | 'filters'>,
  recordable: readonly string[] = [],
) {
  const filters: Record<string, string> = {};
  if (query.text.trim()) {
    filters['searchType'] = query.searchType;
    filters['search'] = REDACTED;
  }
  for (const [key, value] of Object.entries(query.filters)) {
    if (value === '' || key === 'search' || key === 'searchType' || key === 'truncated') continue;
    filters[key] = recordable.includes(key) ? value : REDACTED;
  }
  const size = () => new TextEncoder().encode(JSON.stringify(filters)).length;
  if (size() <= EXPORT_FILTERS_MAX_BYTES) return filters;
  // Whole filters are dropped from the end, and the record says it is incomplete.
  filters['truncated'] = 'true';
  for (const key of Object.keys(filters).reverse()) {
    if (size() <= EXPORT_FILTERS_MAX_BYTES) break;
    if (key !== 'truncated') delete filters[key];
  }
  return filters;
}
