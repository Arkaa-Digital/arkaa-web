import {
  type ExportAuditApi,
  type ExportFormat,
  type ExportRegistration,
  type ExportScope,
  type ExportScreen,
  exportFilters,
} from './export-audit';
import { type Column, toCsv, toXlsx } from './export';
import type { TableQuery } from './table-query';

/** The audit service did not register the export, so nothing was fetched or built. */
export class ExportNotStarted extends Error {
  constructor(readonly reason: unknown) {
    super('Export could not start. Try again.');
    this.name = 'ExportNotStarted';
  }
}

/** Most rows one export may hold (standard 04 §7); above that the user narrows the filters. */
export const EXPORT_ROW_LIMIT = 50_000;
/** Rows asked for per list request of an "All matching rows" export. */
export const EXPORT_PAGE_SIZE = 500;

/** How a column is written: dates as DD-MM-YYYY, amounts with Indian grouping in CSV. */
export type ExportColumn<T> = Pick<Column<T>, 'key' | 'header' | 'numeric'> & {
  format?: 'date' | 'datetime' | 'amount';
};

/**
 * One list request of an export: the screen's query plus the export id and page size, and the
 * export's Cancel signal for the request itself.
 */
export type ExportPageQuery = TableQuery & {
  exportId: string;
  limit: number;
  signal?: AbortSignal;
};
export type ExportSource<T> = (
  query: ExportPageQuery,
) => Promise<{ rows: T[]; nextCursor: string | null }>;

/** Plain rows of text and numbers, as written to the file. */
export type ExportRow = Record<string, string | number>;
export type ExportBuilder = (
  format: ExportFormat,
  columns: ExportColumn<ExportRow>[],
  rows: ExportRow[],
  signal?: AbortSignal,
) => Promise<Uint8Array | string>;

export interface ExportRequest<T> {
  screen: ExportScreen;
  scope: ExportScope;
  format: ExportFormat;
  /** The visible columns in their shown order. */
  columns: ExportColumn<T>[];
  /** PAGE and SELECTED: the rows on the screen. */
  rows?: T[];
  /** ALL_MATCHING: the list port, the screen's current query and the matching count. */
  source?: ExportSource<T>;
  query: Pick<TableQuery, 'searchType' | 'text' | 'filters' | 'sort'>;
  /** Filter keys whose values may be recorded with the export (codes, not typed text). */
  recordableFilters?: readonly string[];
  expectedRowCount?: number;
  audit: ExportAuditApi;
  signal?: AbortSignal;
  onProgress?: (fetched: number, expected: number) => void;
  /** Builds the file; defaults to building it in this thread. */
  build?: ExportBuilder;
  /** File name without extension, e.g. `departments`. */
  fileName: string;
  /** Time zone dates and times are written in: the facility's, as on the screen. */
  timeZone?: string;
  today?: Date;
}

/** The product's default facility time zone. */
export const EXPORT_TIME_ZONE = 'Asia/Kolkata';

export type ExportResult =
  | {
      status: 'done';
      exportId: string;
      rowCount: number;
      file: { name: string; data: Uint8Array | string; type: string };
    }
  | { status: 'cancelled' }
  | { status: 'too-many'; limit: number };

const TYPES: Record<ExportFormat, { extension: string; type: string }> = {
  CSV: { extension: 'csv', type: 'text/csv;charset=utf-8' },
  XLSX: {
    extension: 'xlsx',
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
};

const ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const INR = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Wall clock of an instant in a time zone: [year, month, day, hour, minute], zero-padded. */
function wallClock(instant: Date, timeZone: string): string[] {
  let zone = timeZone;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
  } catch {
    // A facility setting with an unknown zone name falls back to the product default.
    zone = EXPORT_TIME_ZONE;
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return [part('year'), part('month'), part('day'), part('hour'), part('minute')];
}

/**
 * A cell as the user sees it: DD-MM-YYYY dates, Indian grouping for CSV amounts. A plain
 * `yyyy-mm-dd` is a calendar date; a value with `Z` or an offset is an instant, written in the
 * facility time zone like on the screen; a time without an offset is written as it is.
 */
export function exportValue(
  column: Pick<ExportColumn<unknown>, 'format' | 'numeric'>,
  value: unknown,
  format: ExportFormat,
  timeZone: string = EXPORT_TIME_ZONE,
): string | number {
  if (value === null || value === undefined) return '';
  if (column.format === 'date' || column.format === 'datetime') {
    const text = String(value);
    const match = ISO.exec(text);
    if (!match) return text;
    let [, y, m, d, hh, mm] = match;
    if (match[6]) {
      const instant = new Date(text);
      if (Number.isNaN(instant.getTime())) return text;
      [y, m, d, hh, mm] = wallClock(instant, timeZone);
    }
    const date = `${d}-${m}-${y}`;
    return column.format === 'datetime' && hh ? `${date} ${hh}:${mm}` : date;
  }
  if (column.format === 'amount' && typeof value === 'number' && Number.isFinite(value)) {
    return format === 'CSV' ? INR.format(value) : value;
  }
  if (column.numeric && typeof value === 'number') return value;
  return String(value);
}

/** Rows reduced to the visible columns, formatted; nothing else of a record leaves the screen. */
export function exportRows<T>(
  columns: ExportColumn<T>[],
  rows: T[],
  format: ExportFormat,
  timeZone: string = EXPORT_TIME_ZONE,
): { columns: ExportColumn<ExportRow>[]; rows: ExportRow[] } {
  const plain = columns.map((c, i) => ({
    key: `c${i}`,
    header: c.header,
    numeric: c.numeric || c.format === 'amount',
  }));
  const out = rows.map((row) => {
    const record: ExportRow = {};
    columns.forEach((c, i) => (record[`c${i}`] = exportValue(c, row[c.key], format, timeZone)));
    return record;
  });
  return { columns: plain, rows: out };
}

/** Builds the file in this thread; the worker uses the same function. */
export const buildHere: ExportBuilder = async (format, columns, rows) =>
  format === 'CSV' ? toCsv(columns, rows) : toXlsx(columns, rows);

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Runs an export (standard 04 §7): registers it with the audit service before any row is fetched
 * (no row data is sent), pages "All matching rows" through the list port at 500 rows with the
 * export id on every request, stops on Cancel with nothing to download, and refuses more than
 * 50,000 rows instead of cutting the file short. Only the visible columns are written, as shown;
 * masked values arrive masked from the service and are written as they are.
 */
export async function runExport<T>(request: ExportRequest<T>): Promise<ExportResult> {
  const { scope, format, signal } = request;
  const all = scope === 'ALL_MATCHING';
  const known = all ? (request.expectedRowCount ?? Number.NaN) : (request.rows?.length ?? 0);
  if (!Number.isFinite(known) || known < 0)
    throw new Error('The number of matching rows is unknown.');
  if (known > EXPORT_ROW_LIMIT) return { status: 'too-many', limit: EXPORT_ROW_LIMIT };
  if (all && !request.source)
    throw new Error('An export of all matching rows needs a list source.');
  if (signal?.aborted) return { status: 'cancelled' };

  const registration: ExportRegistration = {
    ...request.screen,
    scope,
    format,
    filters: exportFilters(request.query, request.recordableFilters),
    ...(all ? { expectedRowCount: known } : { rowCount: known }),
  };
  let exportId: string;
  try {
    ({ exportId } = await request.audit.register(registration));
  } catch (error) {
    throw new ExportNotStarted(error);
  }
  if (signal?.aborted) return { status: 'cancelled' };

  let rows: T[];
  if (all) {
    rows = [];
    let cursor: string | null = null;
    do {
      request.onProgress?.(rows.length, known);
      let page: Awaited<ReturnType<ExportSource<T>>>;
      try {
        page = await request.source!({
          ...request.query,
          cursor,
          exportId,
          limit: EXPORT_PAGE_SIZE,
          ...(signal ? { signal } : {}),
        });
      } catch (error) {
        if (signal?.aborted) return { status: 'cancelled' };
        throw error;
      }
      if (signal?.aborted) return { status: 'cancelled' };
      rows.push(...page.rows);
      if (rows.length > EXPORT_ROW_LIMIT) return { status: 'too-many', limit: EXPORT_ROW_LIMIT };
      cursor = page.nextCursor;
    } while (cursor);
    request.onProgress?.(rows.length, Math.max(known, rows.length));
  } else {
    rows = request.rows ?? [];
  }

  const plain = exportRows(request.columns, rows, format, request.timeZone);
  let data: Uint8Array | string;
  try {
    data = await (request.build ?? buildHere)(format, plain.columns, plain.rows, signal);
  } catch (error) {
    if (signal?.aborted) return { status: 'cancelled' };
    throw error;
  }
  if (signal?.aborted) return { status: 'cancelled' };
  const today = request.today ?? new Date();
  const stamp = `${pad(today.getDate())}-${pad(today.getMonth() + 1)}-${today.getFullYear()}`;
  const { extension, type } = TYPES[format];
  return {
    status: 'done',
    exportId,
    rowCount: rows.length,
    file: { name: `${request.fileName}-${stamp}.${extension}`, data, type },
  };
}

/** What the export worker receives: plain columns and rows only. */
export interface ExportBuildMessage {
  format: ExportFormat;
  columns: ExportColumn<ExportRow>[];
  rows: ExportRow[];
}

/**
 * Builds the file in a Web Worker when the browser has one, else in this thread. `create` makes
 * the worker; it is a parameter so the bundler sees the worker URL in the calling module.
 */
export function workerBuilder(create: () => Worker | null): ExportBuilder {
  return (format, columns, rows, signal) => {
    let worker: Worker | null = null;
    try {
      worker = create();
    } catch {
      worker = null;
    }
    if (!worker) return buildHere(format, columns, rows);
    const running = worker;
    return new Promise((resolve, reject) => {
      // Cancel ends the worker at once; the export then reports cancelled.
      const cancel = () => {
        running.terminate();
        reject(new Error('The export was cancelled.'));
      };
      signal?.addEventListener('abort', cancel, { once: true });
      const done = () => {
        running.terminate();
        signal?.removeEventListener('abort', cancel);
      };
      running.onmessage = ({ data }: MessageEvent<{ file?: Uint8Array | string }>) => {
        done();
        if (data.file === undefined) reject(new Error('The export file could not be built.'));
        else resolve(data.file);
      };
      running.onerror = () => {
        done();
        reject(new Error('The export file could not be built.'));
      };
      running.postMessage({ format, columns, rows } satisfies ExportBuildMessage);
    });
  };
}
