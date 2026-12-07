import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  ShellSession,
  type TaskAction,
  TaskInboxApi,
  TaskInboxError,
  type WorkflowTask,
} from '@arkaa/core';

const DONE: Record<TaskAction, string> = {
  APPROVE: 'approved',
  REJECT: 'rejected',
  COMPLETE: 'completed',
};

/** HUB-S04 My Tasks: open tasks for me or my roles; approve, reject (comment required) or complete. */
@Component({
  selector: 'arkaa-my-tasks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="grid max-w-5xl gap-6 p-6">
      <h1 class="text-page font-semibold">My tasks</h1>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <table class="text-left" aria-label="My tasks">
        <thead>
          <tr>
            <th class="pr-4">Task</th>
            <th class="pr-4">Workflow</th>
            <th class="pr-4">Due</th>
            <th class="pr-4">Comment</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (t of tasks(); track t.id) {
            <tr>
              <td>{{ t.title }}</td>
              <td>{{ t.workflow }}</td>
              <td class="tabular-nums">{{ t.dueAt }}</td>
              <td>
                <input
                  class="min-h-10 rounded border border-border bg-surface px-2"
                  [attr.aria-label]="'Comment for ' + t.title"
                  [value]="comments()[t.id] ?? ''"
                  (input)="setComment(t.id, $any($event.target).value)"
                />
              </td>
              <td class="flex gap-2">
                <button type="button" (click)="act(t.id, 'APPROVE')">Approve</button>
                <button type="button" (click)="act(t.id, 'REJECT')">Reject</button>
                <button type="button" (click)="act(t.id, 'COMPLETE')">Complete</button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5">No open tasks.</td>
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
})
export class MyTasks {
  private readonly api = inject(TaskInboxApi);
  private readonly session = inject(ShellSession);
  protected readonly tasks = signal<WorkflowTask[]>([]);
  protected readonly comments = signal<Record<string, string>>({});
  protected readonly message = signal('');
  private readonly actor = computed(() => {
    const user = this.session.user();
    return { userId: user?.userId ?? '', roles: user?.roles ?? [] };
  });

  constructor() {
    void this.load();
  }

  protected setComment(id: string, text: string) {
    this.comments.update((c) => ({ ...c, [id]: text }));
  }

  protected async act(id: string, action: TaskAction) {
    try {
      const task = await this.api.act(id, action, this.actor(), this.comments()[id]);
      this.message.set(`${task.title}: ${DONE[action]}.`);
      await this.load();
    } catch (e) {
      this.message.set(
        e instanceof TaskInboxError && e.code === 'comment-required'
          ? 'Add a comment to reject a task'
          : 'This task can no longer be changed',
      );
    }
  }

  private async load() {
    this.tasks.set(await this.api.myTasks(this.actor()));
  }
}
