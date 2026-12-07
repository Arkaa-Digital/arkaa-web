import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { maskPayload, type RunDetail, RunMonitorError, type RunStatus } from '@arkaa/core';
import { Drawer } from '@arkaa/ui';
import { RunMonitorStore } from '../data-access';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

/** HUB-S03 run monitor: runs by status, step history, masked payload, retry and cancel. */
@Component({
  selector: 'arkaa-run-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Drawer],
  template: `
    <section class="grid max-w-5xl gap-6 p-6">
      <div class="flex items-center gap-4">
        <h1 class="text-page font-semibold">Run monitor</h1>
        <label class="ml-auto flex items-center gap-2">
          Status
          <select [class]="field" (change)="filter($any($event.target).value)">
            <option value="">All</option>
            @for (s of statuses; track s) {
              <option [value]="s">{{ s }}</option>
            }
          </select>
        </label>
      </div>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <table class="text-left" aria-label="Workflow runs">
        <thead>
          <tr>
            <th class="pr-4">Workflow</th>
            <th class="pr-4">Version</th>
            <th class="pr-4">Status</th>
            <th class="pr-4">Started</th>
            <th class="pr-4">Trigger event</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (r of runs(); track r.id) {
            <tr>
              <td>{{ r.workflow }}</td>
              <td class="tabular-nums">{{ r.version }}</td>
              <td>{{ r.status }}</td>
              <td class="tabular-nums">{{ r.startedAt }}</td>
              <td>{{ r.triggerEventId }}</td>
              <td><button type="button" (click)="open(r.id)">Open</button></td>
            </tr>
          }
        </tbody>
      </table>
      <arkaa-drawer [title]="'Run ' + (selected()?.id ?? '')" [(open)]="drawerOpen">
        @if (selected(); as run) {
          <p>{{ run.workflow }} v{{ run.version }}, {{ run.status }}, attempt {{ run.attempt }}</p>
          <ol class="grid gap-1" aria-label="Step history">
            @for (step of run.steps; track step.name) {
              <li>
                {{ step.name }}: {{ step.status }}
                @if (step.error) {
                  ({{ step.error }})
                }
              </li>
            }
          </ol>
          <h3 class="font-semibold">Payload (patient data masked)</h3>
          <pre class="overflow-x-auto">{{ payload() }}</pre>
        }
        @if (selected()?.status === 'FAILED') {
          <button drawer-actions type="button" class="min-h-10 px-3" (click)="retry()">
            Retry run
          </button>
        }
        @if (selected()?.status === 'RUNNING') {
          <button drawer-actions type="button" class="min-h-10 px-3" (click)="cancel()">
            Cancel run
          </button>
        }
      </arkaa-drawer>
    </section>
  `,
})
export class RunMonitor {
  private readonly store = inject(RunMonitorStore);
  protected readonly field = field;
  protected readonly statuses: RunStatus[] = ['RUNNING', 'FAILED', 'COMPLETED', 'CANCELLED'];
  /** Entity state comes from the workflow domain store, never held here. */
  protected readonly runs = this.store.entities;
  protected readonly selected = this.store.selected;
  protected readonly drawerOpen = signal(false);
  protected readonly message = signal('');
  /** BR-HUB-06: only the masked copy ever reaches the template. */
  protected readonly payload = computed(() => {
    const run = this.selected();
    return run ? JSON.stringify(maskPayload(run.payload, run.patientFields), null, 2) : '';
  });

  constructor() {
    void this.store.load();
  }

  protected async filter(status: RunStatus | '') {
    await this.store.filter(status);
  }

  protected async open(id: string) {
    this.message.set('');
    await this.store.open(id);
    this.drawerOpen.set(true);
  }

  protected async retry() {
    const run = this.selected();
    if (!run) return;
    await this.act(
      () => this.store.retry(run.id),
      (r) => `Run ${r.id} retried (attempt ${r.attempt}).`,
    );
  }

  protected async cancel() {
    const run = this.selected();
    if (!run) return;
    await this.act(
      () => this.store.cancel(run.id),
      (r) => `Run ${r.id} cancelled.`,
    );
  }

  private async act(call: () => Promise<RunDetail>, done: (r: RunDetail) => string) {
    try {
      const updated = await call();
      this.message.set(done(updated));
    } catch (e) {
      this.message.set(
        e instanceof RunMonitorError && e.code === 'not-allowed'
          ? 'Only failed runs can be retried and running runs cancelled'
          : 'Could not update the run; try again',
      );
    }
  }
}
