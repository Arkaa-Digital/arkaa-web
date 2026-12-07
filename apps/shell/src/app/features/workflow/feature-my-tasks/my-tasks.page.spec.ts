import { Injector, runInInjectionContext, signal } from '@angular/core';
import { InMemoryTaskInboxApi, ShellSession, TaskInboxApi } from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { TaskInboxStore } from '../data-access';
import { MyTasks } from './my-tasks.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends MyTasks {
  readonly state = { tasks: this.tasks, message: this.message, comments: this.comments };
  run = {
    act: (id: string, action: 'APPROVE' | 'REJECT' | 'COMPLETE') => this.act(id, action),
  };
}

async function open(userId = 'user-1', roles = ['nurse']) {
  const api = new InMemoryTaskInboxApi();
  const user = signal({ userId, username: userId, tenantId: 't-1', roles });
  const injector = Injector.create({
    providers: [
      { provide: TaskInboxApi, useValue: api },
      TaskInboxStore,
      { provide: ShellSession, useValue: { user } },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.tasks().length).toBeGreaterThan(0));
  return { api, screen };
}

describe('My tasks (HUB-S04)', () => {
  it('lists tasks for me or my role, soonest due first', async () => {
    const { screen } = await open();
    expect(screen.state.tasks().map((t) => t.id)).toEqual(['task-1', 'task-2', 'task-3']);
  });

  it('completes a task with a comment and drops it from the list', async () => {
    const { screen } = await open();
    screen.state.comments.set({ 'task-2': 'Checked' });
    await screen.run.act('task-2', 'COMPLETE');
    expect(screen.state.message()).toBe('Review medication list: completed.');
    expect(screen.state.tasks().map((t) => t.id)).not.toContain('task-2');
  });

  it('a rejection without a comment is refused with a reason', async () => {
    const { screen } = await open();
    await screen.run.act('task-1', 'REJECT');
    expect(screen.state.message()).toBe('Add a comment to reject a task');
    expect(screen.state.tasks().map((t) => t.id)).toContain('task-1');
  });

  it('approves a task', async () => {
    const { screen } = await open();
    await screen.run.act('task-1', 'APPROVE');
    expect(screen.state.message()).toBe('Approve discharge summary: approved.');
  });
});
