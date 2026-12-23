import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  Button,
  type Column,
  DataTable,
  FilterChips,
  Icon,
  type MenuItem,
  PageHeader,
  type TableQuery,
} from '@arkaa/ui';
import { RunMonitorStore } from '../data-access';
import { applyChip, matchesRun, runChips, type RunRow, runRow, runTone } from './runs-view';

/** HUB-S03 Runs per DOC-007 08d: search, quick filters, every run in words; each run opens on its own page (08e). */
@Component({
  selector: 'arkaa-run-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DataTable, FilterChips, Icon, PageHeader],
  template: `
    <arkaa-page-header
      title="Workflows"
      description="Approval and care pathways the system follows, and how each run went."
    >
      <button actions arkaaButton type="button" (click)="newWorkflow()">
        <arkaa-icon name="add" [size]="18" />New workflow
      </button>
    </arkaa-page-header>
    <section class="rounded-card border border-border bg-surface">
      <div class="border-b border-border px-4 py-3">
        <arkaa-filter-chips
          label="Runs"
          [chips]="chips()"
          [selected]="chip()"
          (selectedChange)="filter($event)"
        />
      </div>
      <arkaa-data-table
        label="Workflow runs"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="name"
        [searchTypes]="searchTypes"
        [rowActions]="rowActions"
        maxHeight="none"
        (open)="open($event.id)"
        (rowAction)="open($event.row.id)"
      />
    </section>
  `,
})
export class RunMonitor {
  private readonly store = inject(RunMonitorStore);
  private readonly router = inject(Router, { optional: true });
  private readonly table = viewChild(DataTable);

  /** Entity state comes from the workflow domain store, never held here. */
  protected readonly runs = this.store.entities;
  /** DOC-007 08d opens on today's runs; selecting the chip again shows every run. */
  protected readonly chip = signal('TODAY');
  protected readonly chips = computed(() => runChips(this.runs()));
  protected readonly key = (row: RunRow) => row.id;
  protected readonly name = (row: RunRow) => `${row.workflow} ${row.subject}`.trim();
  protected readonly columns: Column<RunRow>[] = [
    { key: 'workflow', header: 'Workflow' },
    { key: 'subject', header: 'For' },
    { key: 'step', header: 'Current step' },
    { key: 'started', header: 'Started' },
    { key: 'status', header: 'Status', tone: (value) => runTone(String(value)) },
  ];
  protected readonly searchTypes = [{ code: 'ALL', label: 'Workflow, patient or bill' }];
  protected readonly rowActions: MenuItem[] = [{ id: 'open', label: 'Open' }];
  /** Rows shown for the current chip and search text, newest first as the API returns them. */
  protected readonly source = async ({ text }: TableQuery) => {
    const now = new Date();
    const rows = applyChip(this.runs(), this.chip(), now)
      .filter((r) => matchesRun(r, text))
      .map((r) => runRow(r, now));
    return { rows, nextCursor: null };
  };
  constructor() {
    void this.store.load().then(() => this.table()?.reload());
  }

  protected filter(chip: string): void {
    this.chip.set(this.chip() === chip ? '' : chip);
    this.table()?.reload();
  }

  /** DOC-007 08e: the run opens on its own page under Runs. */
  protected async open(id: string): Promise<void> {
    await this.router?.navigate(['/admin/workflow-runs', id]);
  }

  protected async newWorkflow(): Promise<void> {
    await this.router?.navigate(['/admin/workflows']);
  }
}
