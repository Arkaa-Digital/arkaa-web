import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import {
  EXPORT_FILTERS_MAX_BYTES,
  type ExportAuditApi,
  InMemoryExportAuditApi,
  REDACTED,
  exportFilters,
  exportScreen,
} from './export-audit';
import {
  EXPORT_PAGE_SIZE,
  type ExportColumn,
  type ExportPageQuery,
  type ExportRequest,
  exportRows,
  exportValue,
  runExport,
  workerBuilder,
} from './export-job';

interface Patient {
  id: string;
  name: string;
  uhid: string;
  mobile: string;
  registeredOn: string;
  due: number;
  secret: string;
}

const patients = (count: number): Patient[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: i === 0 ? '=cmd|calc' : `Patient ${i + 1}`,
    uhid: `U-${String(i + 1).padStart(5, '0')}`,
    mobile: 'XXXXXX3210',
    registeredOn: '2026-12-05T09:30:00Z',
    due: 123456.5,
    secret: 'not shown',
  }));

/** Visible columns in the order shown: registration date first, UHID last. */
const columns: ExportColumn<Patient>[] = [
  { key: 'registeredOn', header: 'Registered', format: 'date' },
  { key: 'name', header: 'Name' },
  { key: 'mobile', header: 'Mobile' },
  { key: 'due', header: 'Due', format: 'amount' },
  { key: 'uhid', header: 'UHID' },
];

/** A list port over `all` rows with cursor paging, recording each request. */
function listPort(all: Patient[]) {
  const calls: ExportPageQuery[] = [];
  const source = vi.fn(async (query: ExportPageQuery) => {
    calls.push(query);
    const from = Number(query.cursor ?? 0);
    const to = from + query.limit;
    return { rows: all.slice(from, to), nextCursor: to < all.length ? String(to) : null };
  });
  return { source, calls };
}

const screen = exportScreen('patients.list', 'PATIENT');
const query = { searchType: 'name', text: 'Ravi', filters: { status: 'ACTIVE' }, sort: null };

function request(
  overrides: Partial<ExportRequest<Patient>> = {},
  audit: ExportAuditApi = new InMemoryExportAuditApi(),
): ExportRequest<Patient> {
  return {
    screen,
    scope: 'ALL_MATCHING',
    format: 'XLSX',
    columns,
    query,
    audit,
    fileName: 'patients',
    today: new Date(2026, 11, 26),
    ...overrides,
  };
}

const sheetRows = (data: Uint8Array | string) => {
  const sheet = strFromU8(unzipSync(data as Uint8Array)['xl/worksheets/sheet1.xml']);
  return sheet.match(/<row /g)?.length ?? 0;
};

describe('runExport: all matching rows (WEB-036 AC 1)', () => {
  it('writes 1,234 rows in the visible columns and order with DD-MM-YYYY dates and registers one export', async () => {
    const audit = new InMemoryExportAuditApi();
    const { source, calls } = listPort(patients(1234));
    const result = await runExport(
      request({ source, expectedRowCount: 1234, recordableFilters: ['status'] }, audit),
    );

    expect(result.status).toBe('done');
    if (result.status !== 'done') return;
    expect(result.rowCount).toBe(1234);
    expect(result.file.name).toBe('patients-26-12-2026.xlsx');
    expect(sheetRows(result.file.data)).toBe(1 + 1234);
    const sheet = strFromU8(unzipSync(result.file.data as Uint8Array)['xl/worksheets/sheet1.xml']);
    expect(sheet).toContain('<c r="A1" t="inlineStr"><is><t>Registered</t></is></c>');
    expect(sheet).toContain('<c r="E1" t="inlineStr"><is><t>UHID</t></is></c>');
    expect(sheet).toContain('<c r="A2" t="inlineStr"><is><t>05-12-2026</t></is></c>');
    expect(sheet).toContain('<c r="D2"><v>123456.5</v></c>');
    expect(sheet).not.toContain('not shown');

    expect(audit.registered).toHaveLength(1);
    expect(audit.registered[0]).toMatchObject({
      ...screen,
      scope: 'ALL_MATCHING',
      format: 'XLSX',
      expectedRowCount: 1234,
      filters: { searchType: 'name', search: REDACTED, status: 'ACTIVE' },
    });
    // Pages of 500, each carrying the export id.
    expect(calls.map((c) => c.cursor)).toEqual([null, '500', '1000']);
    expect(calls.every((c) => c.limit === EXPORT_PAGE_SIZE)).toBe(true);
    expect(calls.every((c) => c.exportId === result.exportId)).toBe(true);
    expect(calls[0]).toMatchObject({
      searchType: 'name',
      text: 'Ravi',
      filters: { status: 'ACTIVE' },
    });
  });

  it('registers the export before fetching any row, and fetches nothing when that fails', async () => {
    const order: string[] = [];
    const { source } = listPort(patients(10));
    source.mockImplementation(async () => {
      order.push('fetch');
      return { rows: [], nextCursor: null };
    });
    const audit = {
      register: vi.fn(async () => {
        order.push('register');
        return { exportId: 'e1' };
      }),
    };
    await runExport(request({ source, expectedRowCount: 10 }, audit));
    expect(order).toEqual(['register', 'fetch']);

    const failing = { register: vi.fn(async () => Promise.reject(new Error('403'))) };
    source.mockClear();
    await expect(runExport(request({ source, expectedRowCount: 10 }, failing))).rejects.toThrow(
      'Export could not start. Try again.',
    );
    expect(source).not.toHaveBeenCalled();
  });

  it('reports progress per page', async () => {
    const { source } = listPort(patients(1200));
    const progress = vi.fn();
    await runExport(request({ source, expectedRowCount: 1200, onProgress: progress }));
    expect(progress.mock.calls).toEqual([
      [0, 1200],
      [500, 1200],
      [1000, 1200],
      [1200, 1200],
    ]);
  });
});

describe('runExport: Cancel (WEB-036 AC 2)', () => {
  it('stops paging and returns no file when cancelled during the export', async () => {
    const controller = new AbortController();
    const { source, calls } = listPort(patients(1234));
    source.mockImplementation(async (q: ExportPageQuery) => {
      calls.push(q);
      if (calls.length === 2) controller.abort();
      return { rows: patients(500), nextCursor: String(calls.length * 500) };
    });
    const build = vi.fn();
    const audit = new InMemoryExportAuditApi();
    const result = await runExport(
      request({ source, expectedRowCount: 1234, signal: controller.signal, build }, audit),
    );
    expect(result).toEqual({ status: 'cancelled' });
    expect(calls).toHaveLength(2);
    expect(build).not.toHaveBeenCalled();
    // The one registration made before the first fetch stays; nothing more is posted.
    expect(audit.registered).toHaveLength(1);
  });

  it('passes Cancel to the list request in flight and reports cancelled when it aborts', async () => {
    const controller = new AbortController();
    const seen: (AbortSignal | undefined)[] = [];
    const source = vi.fn(
      (query: ExportPageQuery) =>
        new Promise<{ rows: Patient[]; nextCursor: string | null }>((_, reject) => {
          seen.push(query.signal);
          query.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          queueMicrotask(() => controller.abort());
        }),
    );
    const result = await runExport(
      request({ source, expectedRowCount: 10, signal: controller.signal }),
    );
    expect(result).toEqual({ status: 'cancelled' });
    expect(seen).toEqual([controller.signal]);
  });

  it('a failing list request without Cancel fails the export', async () => {
    const source = vi.fn(async () => Promise.reject(new Error('503')));
    await expect(runExport(request({ source, expectedRowCount: 10 }))).rejects.toThrow('503');
    const build = vi.fn(async () => Promise.reject(new Error('disk')));
    await expect(runExport(request({ scope: 'PAGE', rows: patients(1), build }))).rejects.toThrow(
      'disk',
    );
  });

  it('cancelled before it starts: nothing is registered or fetched', async () => {
    const controller = new AbortController();
    controller.abort();
    const audit = new InMemoryExportAuditApi();
    const { source } = listPort(patients(10));
    const result = await runExport(
      request({ source, expectedRowCount: 10, signal: controller.signal }, audit),
    );
    expect(result).toEqual({ status: 'cancelled' });
    expect(audit.registered).toHaveLength(0);
    expect(source).not.toHaveBeenCalled();
  });

  it('cancelled while the file is built: nothing downloads', async () => {
    const controller = new AbortController();
    const build = vi.fn(async () => {
      controller.abort();
      return 'data';
    });
    const result = await runExport(
      request({ scope: 'PAGE', rows: patients(3), signal: controller.signal, build }),
    );
    expect(result).toEqual({ status: 'cancelled' });
  });
});

describe('runExport: limits and scopes', () => {
  it('asks to narrow the filters above 50,000 rows, before registering or fetching', async () => {
    const audit = new InMemoryExportAuditApi();
    const { source } = listPort([]);
    const result = await runExport(request({ source, expectedRowCount: 50_001 }, audit));
    expect(result).toEqual({ status: 'too-many', limit: 50_000 });
    expect(audit.registered).toHaveLength(0);
    expect(source).not.toHaveBeenCalled();
  });

  it('stops without a file when the service returns more than 50,000 rows', async () => {
    const big = patients(1);
    const source = vi.fn(async () => ({
      rows: Array(EXPORT_PAGE_SIZE).fill(big[0]),
      nextCursor: 'more',
    }));
    const result = await runExport(request({ source, expectedRowCount: 100 }));
    expect(result).toEqual({ status: 'too-many', limit: 50_000 });
    expect(source).toHaveBeenCalledTimes(101);
  });

  it('refuses all matching rows without a count or a source', async () => {
    await expect(runExport(request({ expectedRowCount: undefined }))).rejects.toThrow('unknown');
    await expect(runExport(request({ expectedRowCount: 5 }))).rejects.toThrow('list source');
  });

  it('exports the selected rows as CSV with formulas neutralised and masked values as they are', async () => {
    const audit = new InMemoryExportAuditApi();
    const result = await runExport(
      request({ scope: 'SELECTED', format: 'CSV', rows: patients(2) }, audit),
    );
    expect(result.status).toBe('done');
    if (result.status !== 'done') return;
    expect(result.file.name).toBe('patients-26-12-2026.csv');
    expect(result.file.type).toBe('text/csv;charset=utf-8');
    expect(result.file.data).toBe(
      'Registered,Name,Mobile,Due,UHID\r\n' +
        `05-12-2026,'=cmd|calc,XXXXXX3210,"1,23,456.50",U-00001\r\n` +
        '05-12-2026,Patient 2,XXXXXX3210,"1,23,456.50",U-00002\r\n',
    );
    expect(audit.registered[0]).toMatchObject({ scope: 'SELECTED', format: 'CSV', rowCount: 2 });
    expect(audit.registered[0]).not.toHaveProperty('expectedRowCount');
  });
});

describe('export values', () => {
  it('formats dates, times and amounts as the user sees them', () => {
    expect(exportValue({ format: 'date' }, '2026-01-09', 'CSV')).toBe('09-01-2026');
    expect(exportValue({ format: 'datetime' }, '2026-01-09T14:05:00Z', 'CSV')).toBe(
      '09-01-2026 19:35',
    );
    // An instant after 18:30 UTC is the next day in the facility.
    expect(exportValue({ format: 'datetime' }, '2026-01-09T20:00:00Z', 'CSV')).toBe(
      '10-01-2026 01:30',
    );
    expect(exportValue({ format: 'date' }, '2026-01-09T20:00:00.123Z', 'CSV')).toBe('10-01-2026');
    expect(exportValue({ format: 'datetime' }, '2026-01-09T20:00:00+05:30', 'CSV')).toBe(
      '09-01-2026 20:00',
    );
    expect(exportValue({ format: 'datetime' }, '2026-01-09T20:00:00Z', 'CSV', 'UTC')).toBe(
      '09-01-2026 20:00',
    );
    // A wall-clock time without an offset is written as it is.
    expect(exportValue({ format: 'datetime' }, '2026-01-09T14:05', 'CSV')).toBe('09-01-2026 14:05');
    expect(exportValue({ format: 'datetime' }, '2026-01-09', 'CSV')).toBe('09-01-2026');
    expect(exportValue({ format: 'date' }, 'unknown', 'CSV')).toBe('unknown');
    expect(exportValue({ format: 'date' }, '2026-13-45T99:99Z', 'CSV')).toBe('2026-13-45T99:99Z');
    expect(exportValue({ format: 'amount' }, -1500, 'CSV')).toBe('-1,500.00');
    expect(exportValue({ format: 'amount' }, -1500, 'XLSX')).toBe(-1500);
    expect(exportValue({ numeric: true }, 3, 'CSV')).toBe(3);
    expect(exportValue({}, null, 'CSV')).toBe('');
    expect(exportValue({}, 7, 'CSV')).toBe('7');
  });

  it('falls back to the default time zone for an unknown zone name', () => {
    expect(exportValue({ format: 'datetime' }, '2026-01-09T20:00:00Z', 'CSV', 'Mars/Base')).toBe(
      '10-01-2026 01:30',
    );
  });

  it('keeps only the visible columns', () => {
    const plain = exportRows(columns.slice(1, 2), patients(1), 'CSV');
    expect(plain.columns).toEqual([{ key: 'c0', header: 'Name', numeric: false }]);
    expect(plain.rows).toEqual([{ c0: '=cmd|calc' }]);
  });
});

describe('export screens', () => {
  it('take the module code of the record type, as the audit service checks it', () => {
    expect(exportScreen('admin.departments', 'DEPARTMENT')).toEqual({
      screenId: 'admin.departments',
      moduleCode: 'TEN',
      entityType: 'DEPARTMENT',
    });
    expect(exportScreen('audit.log', 'AUDIT_EVENT').moduleCode).toBe('AUD');
  });
});

describe('export filters', () => {
  it('never sends the typed search text, and filter values only when recordable', () => {
    expect(
      exportFilters({
        searchType: 'name',
        text: '',
        filters: { mobile: '98765', status: 'ACTIVE' },
      }),
    ).toEqual({
      mobile: REDACTED,
      status: REDACTED,
    });
    expect(exportFilters(query, ['status'])).toEqual({
      searchType: 'name',
      search: REDACTED,
      status: 'ACTIVE',
    });
    expect(
      exportFilters({ searchType: 'name', text: ' ', filters: { a: '', b: 'x' } }, ['b']),
    ).toEqual({ b: 'x' });
  });

  it('drops filter values a screen named search, and stays within 4096 bytes', () => {
    const filters: Record<string, string> = { search: 'Ravi Kumar', searchType: 'x' };
    for (let i = 0; i < 20; i++) filters[`f${i}`] = 'v'.repeat(300);
    const sent = exportFilters({ searchType: 'name', text: '', filters }, Object.keys(filters));
    expect(sent).not.toHaveProperty('search');
    expect(new TextEncoder().encode(JSON.stringify(sent)).length).toBeLessThanOrEqual(
      EXPORT_FILTERS_MAX_BYTES,
    );
    expect(sent).toHaveProperty('f0');
    expect(sent['truncated']).toBe('true');
    expect(
      exportFilters({ searchType: 'n', text: '', filters: { truncated: 'x', a: 'b' } }, [
        'a',
        'truncated',
      ]),
    ).toEqual({
      a: 'b',
    });
  });
});

describe('workerBuilder', () => {
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: (() => void) | null = null;
    terminate = vi.fn();
    constructor(private readonly reply: 'file' | 'error' | 'crash') {}
    postMessage(message: { rows: unknown[] }) {
      queueMicrotask(() => {
        if (this.reply === 'crash') this.onerror?.();
        else
          this.onmessage?.({
            data: this.reply === 'file' ? { file: `rows:${message.rows.length}` } : { error: true },
          } as MessageEvent);
      });
    }
  }
  const plain = exportRows(columns, patients(2), 'CSV');

  it('builds in the worker and ends it', async () => {
    const worker = new FakeWorker('file');
    const build = workerBuilder(() => worker as unknown as Worker);
    await expect(build('CSV', plain.columns, plain.rows)).resolves.toBe('rows:2');
    expect(worker.terminate).toHaveBeenCalled();
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const second = workerBuilder(() => new FakeWorker('file') as unknown as Worker);
    await second('CSV', plain.columns, plain.rows, controller.signal);
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });

  it('ends the worker on Cancel', async () => {
    const worker = new FakeWorker('file');
    worker.postMessage = vi.fn();
    const controller = new AbortController();
    const build = workerBuilder(() => worker as unknown as Worker);
    const running = build('CSV', plain.columns, plain.rows, controller.signal);
    controller.abort();
    await expect(running).rejects.toThrow('cancelled');
    expect(worker.terminate).toHaveBeenCalled();
  });

  it('fails when the worker reports an error or crashes', async () => {
    for (const reply of ['error', 'crash'] as const) {
      const build = workerBuilder(() => new FakeWorker(reply) as unknown as Worker);
      await expect(build('CSV', plain.columns, plain.rows)).rejects.toThrow('could not be built');
    }
  });

  it('builds in this thread without workers', async () => {
    for (const create of [
      () => null,
      () => {
        throw new Error('no workers');
      },
    ]) {
      const file = await workerBuilder(create)('CSV', plain.columns, plain.rows);
      expect(String(file)).toContain('Registered,Name');
    }
  });
});
