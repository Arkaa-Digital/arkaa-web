import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { maskPayload, type RunDetail, RunMonitorError } from '@arkaa/core';
import {
  Button,
  type Column,
  DataTable,
  Drawer,
  FilterChips,
  Icon,
  type MenuItem,
  PageHeader,
  StatusChip,
  type TableQuery,
} from '@arkaa/ui';
import { RunMonitorStore } from '../data-access';
import {
  applyChip,
  matchesRun,
  runChips,
  type RunRow,
  runRow,
  runDetailView,
  runTone,
} from './runs-view';

/** HUB-S03 Runs per DOC-007 08d: search, quick filters, every run in words; detail in a drawer. */
@Component({
  selector: 'arkaa-run-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DataTable, Drawer, FilterChips, Icon, PageHeader, StatusChip],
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
    @if (message()) {
      <p role="status" class="mt-3">{{ message() }}</p>
    }

    <arkaa-drawer [title]="selected()?.workflow ?? 'Run'" [(open)]="drawerOpen">
      @if (detail(); as view) {
        <p class="m-0 mb-3 flex items-center gap-2">
          <arkaa-status-chip [tone]="view.tone">{{ view.status }}</arkaa-status-chip>
          <span class="text-text-muted"
            >Version {{ view.version }}, attempt {{ view.attempt }}</span
          >
        </p>
        <h3 class="m-0 mb-2 font-semibold">Steps</h3>
        <ol class="m-0 mb-4 grid list-none gap-2 p-0" aria-label="Step history">
          @for (step of view.steps; track step.name) {
            <li class="rounded border border-border p-3">
              <span class="flex items-center gap-2">
                <span class="font-medium">{{ step.name }}</span>
                <arkaa-status-chip class="ml-auto" [tone]="step.tone">{{
                  step.status
                }}</arkaa-status-chip>
              </span>
              @if (step.error) {
                <span class="text-caption text-text-muted">{{ step.error }}</span>
              }
            </li>
          }
        </ol>
        <h3 class="m-0 mb-2 font-semibold">Data (patient details hidden)</h3>
        <pre class="m-0 overflow-x-auto rounded bg-surface-muted p-3 text-caption">{{
          payload()
        }}</pre>
      }
      @if (selected()?.status === 'FAILED') {
        <button drawer-actions arkaaButton type="button" (click)="retry()">Retry run</button>
      }
      @if (selected()?.status === 'RUNNING') {
        <button drawer-actions arkaaButton variant="secondary" type="button" (click)="cancel()">
          Cancel run
        </button>
      }
    </arkaa-drawer>
  `,
})
export class RunMonitor {
  private readonly store = inject(RunMonitorStore);
  private readonly router = inject(Router, { optional: true });
  private readonly table = viewChild(DataTable);

  /** Entity state comes from the workflow domain store, never held here. */
  protected readonly runs = this.store.entities;
  protected readonly selected = this.store.selected;
  /** DOC-007 08d opens on today's runs; selecting the chip again shows every run. */
  protected readonly chip = signal('TODAY');
  protected readonly chips = computed(() => runChips(this.runs()));
  protected readonly drawerOpen = signal(false);
  protected readonly message = signal('');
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
  protected readonly detail = computed(() => {
    const run = this.selected();
    return run ? { ...runDetailView(run), version: run.version, attempt: run.attempt } : null;
  });
  /** BR-HUB-06: only the masked copy ever reaches the template. */
  protected readonly payload = computed(() => {
    const run = this.selected();
    return run ? JSON.stringify(maskPayload(run.payload, run.patientFields), null, 2) : '';
  });

  constructor() {
    void this.store.load().then(() => this.table()?.reload());
  }

  protected filter(chip: string): void {
    this.chip.set(this.chip() === chip ? '' : chip);
    this.table()?.reload();
  }

  protected async open(id: string) {
    this.message.set('');
    await this.store.open(id);
    this.drawerOpen.set(true);
  }

  protected async newWorkflow(): Promise<void> {
    await this.router?.navigate(['/admin/workflows']);
  }

  protected async retry() {
    const run = this.selected();
    if (!run) return;
    await this.act(
      () => this.store.retry(run.id),
      (r) => `${r.workflow} started again (attempt ${r.attempt}).`,
    );
  }

  protected async cancel() {
    const run = this.selected();
    if (!run) return;
    await this.act(
      () => this.store.cancel(run.id),
      (r) => `${r.workflow} stopped.`,
    );
  }

  private async act(call: () => Promise<RunDetail>, done: (r: RunDetail) => string) {
    try {
      const updated = await call();
      this.message.set(done(updated));
      this.table()?.reload();
    } catch (e) {
      this.message.set(
        e instanceof RunMonitorError && e.code === 'not-allowed'
          ? 'Only failed runs can be started again and running runs stopped'
          : 'Could not update the run; try again',
      );
    }
  }
}
