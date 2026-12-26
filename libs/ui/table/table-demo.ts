import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { devicePreferenceStore } from '../device-preference-store';
import { Button } from '../primitives/button';
import { DataTable, type TableQuery } from './data-table';
import { formatAmount } from '../fields/amount';
import type { Column } from './export';
import type { MenuItem } from '../primitives/menu';
import { GRID_PREFERENCE_SCOPE } from './grid-preferences';

interface DemoPatient {
  uhid: string;
  name: string;
  mobile: string;
  gender: string;
  due: number;
  status: string;
}

/**
 * Test hook for the catalog's synthetic sources (no effect unless a test sets it): `fail` makes
 * that many next requests fail, `paged` pages the long list by 20, `cursors` records each request.
 */
interface DemoHook {
  fail: number;
  paged: boolean;
  cursors: { table: string; cursor: string | null }[];
}

async function demoRequest(table: string, cursor: string | null) {
  const hook = (globalThis as { arkaaTableDemo?: DemoHook }).arkaaTableDemo;
  if (!hook) return false;
  hook.cursors.push({ table, cursor });
  if (hook.fail > 0) {
    hook.fail--;
    await new Promise((done) => setTimeout(done, 50));
    throw new Error('Simulated failure');
  }
  return hook.paged;
}

/** Synthetic records only. */
const PATIENTS: DemoPatient[] = Array.from({ length: 45 }, (_, i) => ({
  uhid: `U-${String(i + 1).padStart(4, '0')}`,
  name: `Test Patient ${String(i + 1).padStart(2, '0')}`,
  mobile: `90000${String(i + 1).padStart(5, '0')}`,
  gender: i % 2 ? 'F' : 'M',
  due: (i * 125.5) % 2000,
  status: i % 3 ? 'Waiting' : 'Billed',
}));

/** Catalog entry: the data table against an in-memory source with 20-row cursor pages. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-table-demo',
  imports: [DataTable],
  template: `
    <div data-testid="table-demo">
      <arkaa-data-table
        label="Example patients"
        exportName="patients"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="key"
        [searchTypes]="searchTypes"
        [filters]="filters"
        [canExport]="true"
        [rowActions]="actions"
        (rowAction)="opened.set($event.action + ' ' + $event.row.uhid)"
        (open)="opened.set('Opened ' + $event.uhid)"
      />
      <p class="text-caption" data-testid="table-opened">{{ opened() }}</p>
    </div>
  `,
})
export class TableDemo {
  protected readonly opened = signal('');
  protected readonly actions = [
    { id: 'Viewed', label: 'View details' },
    { id: 'Printed', label: 'Print slip' },
  ];
  protected readonly key = (row: DemoPatient) => row.uhid;
  protected readonly columns: Column<DemoPatient>[] = [
    { key: 'uhid', header: 'UHID' },
    { key: 'name', header: 'Name' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'gender', header: 'Gender' },
    { key: 'status', header: 'Status', tone: (value) => (value === 'Billed' ? 'done' : 'waiting') },
    { key: 'due', header: 'Due (₹)', numeric: true },
  ];
  protected readonly searchTypes = [
    { code: 'name', label: 'Name' },
    { code: 'uhid', label: 'UHID' },
    { code: 'mobile', label: 'Mobile' },
  ];
  protected readonly filters = [
    {
      key: 'gender',
      label: 'Gender',
      options: [
        { code: 'F', label: 'Female' },
        { code: 'M', label: 'Male' },
      ],
    },
  ];
  protected readonly source = async (query: TableQuery) => {
    await demoRequest('patients', query.cursor);
    await new Promise((done) => setTimeout(done, 50));
    const field = query.searchType as 'name' | 'uhid' | 'mobile';
    const text = query.text.toLowerCase();
    const matches = PATIENTS.filter(
      (p) =>
        (!text || p[field].toLowerCase().includes(text)) &&
        (!query.filters['gender'] || p.gender === query.filters['gender']),
    );
    const start = Number(query.cursor ?? 0);
    const end = start + 20;
    return {
      rows: matches.slice(start, end),
      nextCursor: end < matches.length ? String(end) : null,
    };
  };
}

interface DemoVisit {
  id: string;
  name: string;
  department: string;
  amount: number;
}

/** Synthetic records only: 10,000 rows, rendered with virtual scroll. */
const DEPARTMENTS = ['General medicine', 'Paediatrics', 'Orthopaedics', 'Cardiology'] as const;
const VISITS: DemoVisit[] = Array.from({ length: 10_000 }, (_, i) => ({
  id: `V-${String(i + 1).padStart(5, '0')}`,
  name: `Test Patient ${String(i + 1).padStart(5, '0')}`,
  department: DEPARTMENTS[i % 4] ?? 'General medicine',
  amount: (i * 37) % 5000,
}));

/** Catalog entry: a long list kept smooth by rendering only the visible rows (above 100). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-virtual-table-demo',
  imports: [DataTable],
  template: `
    <arkaa-data-table
      label="Example visits"
      maxHeight="420px"
      [searchShortcut]="false"
      [columns]="columns"
      [source]="source"
      [rowKey]="key"
    />
  `,
})
export class VirtualTableDemo {
  protected readonly key = (row: DemoVisit) => row.id;
  protected readonly columns: Column<DemoVisit>[] = [
    { key: 'id', header: 'Visit' },
    { key: 'name', header: 'Name' },
    { key: 'department', header: 'Department' },
    { key: 'amount', header: 'Amount (₹)', numeric: true },
  ];
  protected readonly source = async (query: TableQuery) => {
    const paged = await demoRequest('visits', query.cursor);
    const text = query.text.toLowerCase();
    const rows = text ? VISITS.filter((v) => v.name.toLowerCase().includes(text)) : VISITS;
    if (!paged) return { rows, nextCursor: null };
    const start = Number(query.cursor ?? 0);
    return {
      rows: rows.slice(start, start + 20),
      nextCursor: start + 20 < rows.length ? String(start + 20) : null,
    };
  };
}

/**
 * Catalog entry (WEB-035): a grid with a `gridId`. Text size, hidden columns and widths are kept
 * on this device for a fixed gallery user; selecting rows shows the bulk bar, and the footer shows
 * the loaded range of all matching rows.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-grid-demo',
  imports: [Button, DataTable],
  providers: [
    {
      provide: GRID_PREFERENCE_SCOPE,
      useFactory: () => ({ store: devicePreferenceStore(), userId: () => 'gallery' }),
    },
  ],
  template: `
    <div data-testid="grid-demo">
      <arkaa-data-table
        label="Example grid"
        gridId="ui-grid-demo"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="key"
        [searchTypes]="searchTypes"
        [rowActions]="actions"
        primaryAction="PRINT"
        (rowAction)="note.set(actionLabel($event.action) + ' ' + $event.row.uhid)"
        (open)="note.set('Opened ' + $event.uhid)"
        (selectionChange)="chosen.set($event.length)"
      >
        <button
          table-bulk
          arkaaButton
          variant="secondary"
          type="button"
          (click)="note.set('Print slips for ' + chosen())"
        >
          Print slips
        </button>
      </arkaa-data-table>
      <p class="text-caption" data-testid="grid-demo-note">{{ note() }}</p>
    </div>
  `,
})
export class GridDemo {
  protected readonly note = signal('');
  protected readonly actions: MenuItem[] = [
    { id: 'PRINT', label: 'Print slip', icon: 'printer' },
    { id: 'EDIT', label: 'Edit', icon: 'edit' },
  ];
  protected readonly chosen = signal(0);
  protected readonly actionLabel = (id: string) =>
    this.actions.find((item) => item.id === id)?.label ?? '';
  protected readonly key = (row: DemoPatient) => row.uhid;
  protected readonly columns: Column<DemoPatient>[] = [
    { key: 'uhid', header: 'UHID' },
    { key: 'name', header: 'Name' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'status', header: 'Status', tone: (value) => (value === 'Billed' ? 'done' : 'waiting') },
    {
      key: 'due',
      header: 'Due (₹)',
      numeric: true,
      display: (value) => formatAmount(Number(value)),
    },
  ];
  protected readonly searchTypes = [{ code: 'name', label: 'Name' }];
  protected readonly source = async (query: TableQuery) => {
    await new Promise((done) => setTimeout(done, 50));
    const text = query.text.toLowerCase();
    const matches = PATIENTS.filter((p) => !text || p.name.toLowerCase().includes(text));
    const start = Number(query.cursor ?? 0);
    const end = start + 20;
    return {
      rows: matches.slice(start, end),
      nextCursor: end < matches.length ? String(end) : null,
      total: matches.length,
    };
  };
}
