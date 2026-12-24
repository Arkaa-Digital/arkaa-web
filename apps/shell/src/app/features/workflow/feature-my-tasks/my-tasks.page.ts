import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ShellSession, type TaskAction, TaskInboxError, type WorkflowTask } from '@arkaa/core';
import {
  Button,
  type Column,
  DataTable,
  Drawer,
  Field,
  FieldInput,
  FilterChips,
  type MenuItem,
  PageHeader,
  type TableQuery,
} from '@arkaa/ui';
import { TaskInboxStore } from '../data-access';
import {
  applyTaskChip,
  dueText,
  matchesTask,
  taskChips,
  type TaskRow,
  taskRow,
  taskTone,
} from './tasks-view';

const DONE: Record<TaskAction, string> = {
  APPROVE: 'approved',
  REJECT: 'rejected',
  COMPLETE: 'completed',
};

/** Approval tasks get Approve and Reject (DOC-007 08g); other steps are completed. */
const isApproval = (task: WorkflowTask) => /^approve\b/i.test(task.title);

/**
 * HUB-S04 My tasks per DOC-007 08f/08g: open, overdue and done today; the task opens in a drawer
 * to approve, reject (comment required) or complete.
 */
@Component({
  selector: 'arkaa-my-tasks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DataTable, Drawer, Field, FieldInput, FilterChips, PageHeader],
  template: `
    <arkaa-page-header
      title="My tasks"
      description="Approvals and steps waiting for you or your role."
    />
    <section class="rounded-card border border-border bg-surface">
      <div class="border-b border-border px-4 py-3">
        <arkaa-filter-chips
          label="Tasks"
          [chips]="chips()"
          [selected]="chip()"
          (selectedChange)="filter($event)"
        />
      </div>
      <arkaa-data-table
        label="My tasks"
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

    <arkaa-drawer [title]="selected()?.title ?? 'Task'" [(open)]="drawerOpen">
      @if (selected(); as task) {
        <dl class="m-0 mb-6 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2">
          @for (fact of task.facts ?? []; track fact.label) {
            <dt class="text-text-muted">{{ fact.label }}</dt>
            <dd class="m-0">{{ fact.value }}</dd>
          }
          <dt class="text-text-muted">Due</dt>
          <dd class="m-0">{{ due() }}</dd>
        </dl>
        @if (task.status === 'OPEN') {
          <arkaa-field
            label="Comment"
            [hint]="approval() ? 'Required when you reject' : 'Optional'"
          >
            <input
              arkaaInput
              [value]="comment()"
              (input)="comment.set($any($event.target).value)"
            />
          </arkaa-field>
        }
      }
      @if (canDecide()) {
        <button
          drawer-actions
          arkaaButton
          variant="secondary"
          type="button"
          (click)="act('REJECT')"
        >
          Reject
        </button>
      }
      @if (canDecide()) {
        <button drawer-actions arkaaButton type="button" (click)="act('APPROVE')">Approve</button>
      }
      @if (canComplete()) {
        <button drawer-actions arkaaButton type="button" (click)="act('COMPLETE')">
          Mark as done
        </button>
      }
    </arkaa-drawer>
  `,
})
export class MyTasks {
  private readonly store = inject(TaskInboxStore);
  private readonly session = inject(ShellSession);
  private readonly table = viewChild(DataTable);

  /** Entity state comes from the workflow domain store, never held here. */
  protected readonly tasks = this.store.entities;
  protected readonly done = this.store.done;
  protected readonly chip = signal('OPEN');
  protected readonly chips = computed(() => taskChips(this.tasks(), this.done()));
  protected readonly selectedId = signal('');
  protected readonly selected = computed(
    () => [...this.tasks(), ...this.done()].find((t) => t.id === this.selectedId()) ?? null,
  );
  protected readonly approval = computed(() => {
    const task = this.selected();
    return !!task && isApproval(task);
  });
  protected readonly canDecide = computed(
    () => this.selected()?.status === 'OPEN' && this.approval(),
  );
  protected readonly canComplete = computed(
    () => this.selected()?.status === 'OPEN' && !this.approval(),
  );
  protected readonly due = computed(() => {
    const task = this.selected();
    return task ? dueText(task.dueAt) : '';
  });
  protected readonly drawerOpen = signal(false);
  protected readonly comment = signal('');
  protected readonly message = signal('');
  private readonly actor = computed(() => {
    const user = this.session.user();
    return { userId: user?.userId ?? '', roles: user?.roles ?? [] };
  });
  protected readonly key = (row: TaskRow) => row.id;
  protected readonly name = (row: TaskRow) => row.task;
  protected readonly columns: Column<TaskRow>[] = [
    { key: 'task', header: 'Task' },
    { key: 'workflow', header: 'Workflow' },
    { key: 'for', header: 'For' },
    { key: 'due', header: 'Due' },
    { key: 'status', header: 'Status', tone: (value) => taskTone(String(value)) },
  ];
  protected readonly searchTypes = [{ code: 'ALL', label: 'Task, patient or bill' }];
  protected readonly rowActions: MenuItem[] = [{ id: 'open', label: 'Open' }];
  /** Rows for the current chip and search text, soonest due first as the API returns them. */
  protected readonly source = async ({ text }: TableQuery) => {
    const now = new Date();
    const rows = applyTaskChip(this.tasks(), this.done(), this.chip(), now)
      .filter((t) => matchesTask(t, text))
      .map((t) => taskRow(t, this.actor(), now));
    return { rows, nextCursor: null };
  };

  constructor() {
    void this.store.load(this.actor()).then(() => this.table()?.reload());
  }

  protected filter(chip: string): void {
    this.chip.set(chip || 'OPEN');
    this.table()?.reload();
  }

  protected open(id: string): void {
    this.message.set('');
    this.comment.set('');
    this.selectedId.set(id);
    this.drawerOpen.set(true);
  }

  protected async act(action: TaskAction) {
    const task = this.selected();
    if (!task) return;
    try {
      await this.store.act(task.id, action, this.actor(), this.comment());
      this.message.set(`${task.title}: ${DONE[action]}.`);
      this.drawerOpen.set(false);
      this.table()?.reload();
    } catch (e) {
      const code = e instanceof TaskInboxError ? e.code : null;
      this.message.set(
        code === 'comment-required'
          ? 'Add a comment to reject a task'
          : code === 'comment-too-long'
            ? 'Keep the comment to 1000 characters'
            : 'This task can no longer be changed',
      );
    }
  }
}
