import { Injector, input, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../primitives/toaster';
import { ExportAuditApi, InMemoryExportAuditApi } from './export-audit';
import type { ExportColumn, ExportPageQuery } from './export-job';
import { ExportMenu, exportWorker } from './export-menu';

const download = vi.hoisted(() => vi.fn());
vi.mock('./export', async (actual) => ({ ...(await actual<object>()), download }));

interface Row {
  code: string;
}
const rows = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ code: `W-${i}` }));
const columns: ExportColumn<Row>[] = [{ key: 'code', header: 'Code' }];

function menu(options: {
  permitted?: boolean;
  total?: number | null;
  source?: ((q: ExportPageQuery) => Promise<{ rows: Row[]; nextCursor: string | null }>) | null;
  audit?: ExportAuditApi;
}) {
  const toasts = { show: vi.fn() };
  const audit = options.audit ?? new InMemoryExportAuditApi();
  class Bound extends ExportMenu {
    override readonly screen = input({ screenId: 's', moduleCode: 'ORG', entityType: 'Ward' });
    override readonly columns = input(columns as ExportColumn<never>[]);
    override readonly fileName = input('wards');
    override readonly query = input({ searchType: 'name', text: '', filters: {}, sort: null });
    override readonly pageRows = input<readonly unknown[]>(rows(5));
    override readonly selectedRows = input<readonly unknown[]>(rows(2));
    override readonly source = input(options.source ?? null) as never;
    override readonly total = input(options.total ?? null);
    override readonly permitted = input(options.permitted ?? true);
    readonly view = {
      items: this.items,
      running: this.running,
      progress: this.progress,
      percent: this.percent,
      choose: (id: string) => this.choose(id),
      cancel: () => this.cancel(),
    };
  }
  const injector = Injector.create({
    providers: [
      { provide: Toasts, useValue: toasts },
      { provide: ExportAuditApi, useValue: audit },
    ],
  });
  return { bound: runInInjectionContext(injector, () => new Bound()), toasts, audit };
}

describe('ExportMenu', () => {
  beforeEach(() => download.mockClear());

  it('downloads the current page and says how many rows', async () => {
    const { bound, toasts, audit } = menu({});
    expect(bound.view.items().map((i) => i.id)).toEqual([
      'PAGE:CSV',
      'PAGE:XLSX',
      'SELECTED:CSV',
      'SELECTED:XLSX',
    ]);
    await bound.view.choose('SELECTED:CSV');
    expect(download).toHaveBeenCalledWith(
      expect.stringMatching(/^wards-.*\.csv$/),
      'Code\r\nW-0\r\nW-1\r\n',
      'text/csv;charset=utf-8',
    );
    expect(toasts.show).toHaveBeenCalledWith('success', 'Exported 2 rows');
    expect((audit as InMemoryExportAuditApi).registered[0]).toMatchObject({ rowCount: 2 });
  });

  it('pages all matching rows with progress, and Cancel downloads nothing', async () => {
    let release: () => void = () => undefined;
    const source = vi.fn(
      () =>
        new Promise<{ rows: Row[]; nextCursor: string | null }>((resolve) => {
          release = () => resolve({ rows: rows(500), nextCursor: 'next' });
        }),
    );
    const { bound, toasts } = menu({ source, total: 1234 });
    expect(bound.view.items().map((i) => i.id)).toContain('ALL_MATCHING:XLSX');
    const running = bound.view.choose('ALL_MATCHING:XLSX');
    await vi.waitFor(() => expect(source).toHaveBeenCalled());
    expect(bound.view.running()).toBe(true);
    expect(bound.view.progress()).toBe('0 of 1,234 rows');
    bound.view.cancel();
    release();
    await running;
    expect(bound.view.running()).toBe(false);
    expect(download).not.toHaveBeenCalled();
    expect(toasts.show).toHaveBeenCalledWith('info', 'Export cancelled. Nothing was downloaded.');
  });

  it('asks to narrow the filters above 50,000 rows', async () => {
    const { bound, toasts } = menu({ source: vi.fn(), total: 60_000 });
    await bound.view.choose('ALL_MATCHING:CSV');
    expect(toasts.show).toHaveBeenCalledWith(
      'warning',
      'More than 50,000 rows match. Narrow the filters to export.',
    );
  });

  it('says the export could not start when registration fails or is refused', async () => {
    for (const refusal of [{ reason: 'not-allowed' }, new Error('503')]) {
      const audit = { register: vi.fn(async () => Promise.reject(refusal)) };
      const { bound, toasts } = menu({ audit: audit as unknown as ExportAuditApi });
      await bound.view.choose('PAGE:CSV');
      expect(toasts.show).toHaveBeenCalledWith('error', 'Export could not start. Try again.');
    }
    expect(download).not.toHaveBeenCalled();
  });

  it('asks to try again when the list fails after the export started', async () => {
    const source = vi.fn(async () => Promise.reject(new Error('503')));
    const { bound, toasts } = menu({ source, total: 10 });
    await bound.view.choose('ALL_MATCHING:CSV');
    expect(toasts.show).toHaveBeenCalledWith('error', 'Could not export. Try again.');
    expect(download).not.toHaveBeenCalled();
  });

  it('does nothing without the permission or for an unknown choice', async () => {
    const { bound, audit } = menu({ permitted: false });
    await bound.view.choose('PAGE:CSV');
    await menu({}).bound.view.choose('PAGE:PDF');
    expect((audit as InMemoryExportAuditApi).registered).toHaveLength(0);
    expect(download).not.toHaveBeenCalled();
    expect(bound.view.percent()).toBe(0);
  });

  it('has no worker outside a browser', () => {
    expect(exportWorker()).toBeNull();
  });
});
