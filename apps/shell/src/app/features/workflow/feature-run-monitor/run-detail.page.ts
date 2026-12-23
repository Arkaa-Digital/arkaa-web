import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { type RunDetail, RunMonitorError } from '@arkaa/core';
import { Button, type Column, type Crumb, DataTable, Icon, PageHeader } from '@arkaa/ui';
import { RunMonitorStore } from '../data-access';
import { runTone } from './runs-view';
import { dataFacts, failureNotice, runSubtitle, type StepRow, stepRows } from './run-detail-view';

/**
 * HUB-S03 run detail per DOC-007 08e: what happened in words, where a failed run stopped, the
 * step history and the received data from the masked copy only (BR-HUB-06). "Skip step" is not
 * offered until skipping is supported with an audit record (decision on arkaa-web#8).
 */
@Component({
  selector: 'arkaa-run-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DataTable, Icon, PageHeader],
  template: `
    <arkaa-page-header
      [title]="run()?.workflow ?? 'Run'"
      [description]="subtitle()"
      [crumbs]="crumbs()"
    >
      @if (run()?.status === 'RUNNING') {
        <button actions arkaaButton variant="secondary" type="button" (click)="cancel()">
          Cancel run
        </button>
      }
      @if (run()?.status === 'FAILED') {
        <button actions arkaaButton type="button" (click)="retry()">Retry step</button>
      }
    </arkaa-page-header>

    @if (notice(); as n) {
      <section role="alert" class="mb-4 flex gap-3 rounded-card bg-flag-clinical px-5 py-4">
        <arkaa-icon name="warning" [size]="20" class="mt-0.5 text-flag-clinical-text" />
        <div class="grid gap-1">
          <h2 class="m-0 text-body font-semibold text-text">{{ n.title }}</h2>
          <p class="m-0 text-body text-text-muted">{{ n.text }}</p>
        </div>
      </section>
    }
    @if (message()) {
      <p role="status" class="mb-4">{{ message() }}</p>
    }

    <section class="mb-4 rounded-card border border-border bg-surface">
      <h2 class="m-0 border-b border-border px-4 py-3 text-body font-semibold">Step history</h2>
      <arkaa-data-table
        label="Step history"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="stepName"
        [searchShortcut]="false"
        maxHeight="none"
      />
    </section>

    <section class="rounded-card border border-border bg-surface">
      <header class="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 class="m-0 text-body font-semibold">Data received</h2>
        <span class="text-caption text-text-muted">Personal details are hidden</span>
      </header>
      <dl class="m-0 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 px-4 py-3 text-body">
        @for (fact of facts(); track fact.label) {
          <dt class="text-text-muted">{{ fact.label }}</dt>
          <dd class="m-0">{{ fact.value }}</dd>
        } @empty {
          <dd class="col-span-2 m-0 text-text-muted">No data was received.</dd>
        }
      </dl>
    </section>
  `,
})
export class RunDetailPage {
  protected readonly store = inject(RunMonitorStore);
  private readonly table = viewChild(DataTable);

  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly run = this.store.selected;
  protected readonly message = signal('');
  protected readonly subtitle = computed(() => {
    const run = this.run();
    return run ? runSubtitle(run) : '';
  });
  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: 'Administration', link: '/admin' },
    { label: 'Workflows', link: '/admin/workflows' },
    { label: 'Runs', link: '/admin/workflow-runs' },
    { label: this.run()?.subject ?? this.run()?.workflow ?? 'Run' },
  ]);
  protected readonly notice = computed(() => {
    const run = this.run();
    return run ? failureNotice(run) : null;
  });
  /** BR-HUB-06: only the masked copy ever reaches the template. */
  protected readonly facts = computed(() => {
    const run = this.run();
    return run ? dataFacts(run) : [];
  });
  protected readonly key = (row: StepRow) => row.key;
  protected readonly stepName = (row: StepRow) => row.step;
  protected readonly columns: Column<StepRow>[] = [
    { key: 'time', header: 'Time' },
    { key: 'step', header: 'Step' },
    {
      key: 'result',
      header: 'Result',
      tone: (value) => (value === 'Done' ? 'done' : runTone(String(value))),
    },
    { key: 'by', header: 'By' },
  ];
  protected readonly source = async () => {
    const run = this.run();
    return { rows: run ? stepRows(run) : [], nextCursor: null };
  };

  constructor() {
    queueMicrotask(() => void this.load());
  }

  protected async load(): Promise<void> {
    try {
      await this.store.open(this.id);
      this.table()?.reload();
    } catch {
      this.message.set('This run could not be found');
    }
  }

  protected async retry() {
    await this.act(
      (id) => this.store.retry(id),
      (r) => `${r.workflow} started again (attempt ${r.attempt}).`,
    );
  }

  protected async cancel() {
    await this.act(
      (id) => this.store.cancel(id),
      (r) => `${r.workflow} stopped.`,
    );
  }

  private async act(call: (id: string) => Promise<RunDetail>, done: (r: RunDetail) => string) {
    const run = this.run();
    if (!run) return;
    try {
      this.message.set(done(await call(run.id)));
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
