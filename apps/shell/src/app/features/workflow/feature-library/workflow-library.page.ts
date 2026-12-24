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
  HttpPipelineApi,
  PipelineError,
  WorkflowApi,
  type WorkflowSummary,
  type WorkflowTemplate,
} from '@arkaa/core';
import {
  Button,
  type Column,
  DataTable,
  Drawer,
  FilterChips,
  Icon,
  type MenuItem,
  Notice,
  PageHeader,
  type TableQuery,
} from '@arkaa/ui';
import {
  areaLabel,
  PIPELINE_ID,
  pipelineSummary,
  statusChips,
  type WorkflowRow,
  workflowRow,
  workflowTone,
} from './workflows-view';

/**
 * HUB-S01 Workflow library per DOC-007 08: search, status chips, new workflow from a template.
 * With "pipelines" in liveApis it lists only the tenant's pipelines from the workflow service
 * (CORE-041) and "New workflow" opens the pipeline editor: processes have no service API yet, so
 * synthetic processes and templates are never mixed with live data.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-workflow-library',
  imports: [Button, DataTable, Drawer, FilterChips, Icon, Notice, PageHeader],
  template: `
    <arkaa-page-header
      title="Workflows"
      description="Approval and care pathways the system follows, and how each run went."
    >
      <button actions arkaaButton type="button" (click)="openTemplates()">
        <arkaa-icon name="add" [size]="18" />New workflow
      </button>
    </arkaa-page-header>
    @if (refused()) {
      <div class="mb-4">
        <arkaa-notice title="Pipelines are not shown" role="status">
          Listing pipelines needs permission to edit pipelines for the whole organisation. Ask an
          administrator for it.
        </arkaa-notice>
      </div>
    }
    <section class="rounded-card border border-border bg-surface">
      <div class="border-b border-border px-4 py-3">
        <arkaa-filter-chips
          label="Status"
          [chips]="chips()"
          [selected]="status()"
          (selectedChange)="filter($event)"
        />
      </div>
      <arkaa-data-table
        label="Workflows"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="name"
        [searchTypes]="searchTypes"
        [rowActions]="rowActions"
        maxHeight="none"
        (open)="edit($event.id)"
        (rowAction)="edit($event.row.id)"
      />
    </section>

    <arkaa-drawer title="New workflow" [(open)]="choosing">
      <p class="m-0 mb-3 text-text-muted">Start from a ready-made pathway and adjust it.</p>
      <ul class="m-0 grid list-none gap-2 p-0">
        @for (t of templates(); track t.code) {
          <li class="flex items-center gap-3 rounded border border-border p-3">
            <span class="grid">
              <span class="font-medium">{{ t.name }}</span>
              <span class="text-caption text-text-muted">{{ t.area }}</span>
            </span>
            <button
              arkaaButton
              variant="secondary"
              type="button"
              class="ml-auto"
              (click)="clone(t)"
            >
              Use<span class="sr-only"> {{ t.name }}</span>
            </button>
          </li>
        }
      </ul>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="choosing.set(false)"
      >
        Cancel
      </button>
    </arkaa-drawer>
  `,
})
export class WorkflowLibrary {
  private readonly api = inject(WorkflowApi);
  private readonly pipelines = inject(HttpPipelineApi, { optional: true });
  private readonly router = inject(Router);
  private readonly table = viewChild(DataTable);

  protected readonly choosing = signal(false);
  protected readonly templates = signal<(WorkflowTemplate & { area: string })[]>([]);
  protected readonly all = signal<WorkflowSummary[]>([]);
  protected readonly status = signal('');
  protected readonly chips = computed(() => statusChips(this.all()));
  protected readonly key = (row: WorkflowRow) => row.id;
  protected readonly name = (row: WorkflowRow) => row.name;
  protected readonly columns: Column<WorkflowRow>[] = [
    { key: 'name', header: 'Name' },
    { key: 'area', header: 'Area' },
    { key: 'steps', header: 'Steps', numeric: true },
    { key: 'lastRun', header: 'Last run' },
    { key: 'status', header: 'Status', tone: (value) => workflowTone(String(value)) },
  ];
  protected readonly searchTypes = [{ code: 'name', label: 'Name' }];
  protected readonly rowActions: MenuItem[] = [{ id: 'open', label: 'Open' }];
  protected readonly source = async ({ text }: TableQuery) => {
    const term = text.trim().toLowerCase();
    const found = (await this.entries()).filter((w) => w.name.toLowerCase().includes(term));
    this.all.set(found);
    const status = this.status();
    const now = new Date();
    return {
      rows: found.filter((w) => !status || w.status === status).map((w) => workflowRow(w, now)),
      nextCursor: null,
    };
  };

  /** The live list is read once per visit; search and status filter it here (CORE-041). */
  private live: Promise<WorkflowSummary[]> | null = null;
  protected readonly refused = signal(false);

  private async entries(): Promise<WorkflowSummary[]> {
    if (!this.pipelines) return this.api.list();
    const pipelines = this.pipelines;
    const request = (this.live ??= pipelines.list().then((list) => list.map(pipelineSummary)));
    try {
      const found = await request;
      this.refused.set(false);
      return found;
    } catch (error) {
      if (this.live === request) this.live = null;
      if (error instanceof PipelineError && error.code === 'forbidden') {
        this.refused.set(true);
        return [];
      }
      throw error;
    }
  }

  protected filter(status: string): void {
    this.status.set(status);
    this.table()?.reload();
  }

  protected async openTemplates(): Promise<void> {
    if (this.pipelines) {
      await this.router.navigate(['/admin/workflows/pipelines']);
      return;
    }
    this.templates.set(
      (await this.api.templates()).map((t) => ({ ...t, area: areaLabel(t.module) })),
    );
    this.choosing.set(true);
  }

  protected async clone(template: WorkflowTemplate): Promise<void> {
    const copy = await this.api.cloneTemplate(template.code);
    this.choosing.set(false);
    await this.edit(copy.id);
  }

  protected async edit(id: string): Promise<void> {
    if (id.startsWith(PIPELINE_ID)) {
      const entry = this.all().find((w) => w.id === id);
      await this.router.navigate(['/admin/workflows/pipelines'], {
        queryParams: { code: id.slice(PIPELINE_ID.length), version: entry?.version ?? 1 },
      });
      return;
    }
    await this.router.navigate(['/admin/workflows', id]);
  }
}
