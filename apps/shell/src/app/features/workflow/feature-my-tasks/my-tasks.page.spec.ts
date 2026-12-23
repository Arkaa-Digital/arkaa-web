import { Injector, runInInjectionContext, signal } from '@angular/core';
import { InMemoryTaskInboxApi, ShellSession, TaskInboxApi } from '@arkaa/core';
import type { TableQuery } from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import { TaskInboxStore } from '../data-access';
import { MyTasks } from './my-tasks.page';
import type { TaskRow } from './tasks-view';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends MyTasks {
  readonly state = {
    tasks: this.tasks,
    chips: this.chips,
    message: this.message,
    comment: this.comment,
    selected: this.selected,
    approval: this.approval,
    drawerOpen: this.drawerOpen,
  };
  run = {
    open: (id: string) => this.open(id),
    act: (action: 'APPROVE' | 'REJECT' | 'COMPLETE') => this.act(action),
    filter: (chip: string) => this.filter(chip),
    rows: async (text = '') => (await this.source({ text } as TableQuery)).rows as TaskRow[],
  };
}

async function open(userId = 'user-billing-manager', roles = ['billing-manager', 'front-office']) {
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

describe('My tasks (HUB-S04, DOC-007 08f/08g)', () => {
  it('lists my open tasks in words, soonest due first, with chip counts', async () => {
    const { screen } = await open();
    const rows = await screen.run.rows();
    expect(rows.map((r) => r.task)).toEqual([
      'Approve registration',
      'Approve discount of 15%',
      'Sign discharge summary',
    ]);
    expect(rows.map((r) => r.for)).toEqual([
      'Front desk lead',
      'Billing officer',
      'Assigned to you',
    ]);
    expect(rows.map((r) => r.status)).toEqual(['Overdue', 'Open', 'Open']);
    expect(rows[1]!.due).toBe('In 18 min');
    const shown = rows.map((r) => [r.task, r.workflow, r.for, r.due, r.status].join(' '));
    expect(shown.join(' ')).not.toMatch(/OPEN|billing-manager|task-/);
    const counts = screen.state.chips().map((c) => `${c.label} ${c.count}`);
    expect(counts.slice(0, 2)).toEqual(['Open 3', 'Overdue 1']);
  });

  it('filters overdue tasks and searches by patient or bill', async () => {
    const { screen } = await open();
    screen.run.filter('OVERDUE');
    expect((await screen.run.rows()).map((r) => r.task)).toEqual(['Approve registration']);
    screen.run.filter('OPEN');
    expect((await screen.run.rows('imran')).map((r) => r.task)).toEqual([
      'Approve discount of 15%',
    ]);
  });

  it('opens an approval with its facts; a rejection without a comment is refused', async () => {
    const { screen } = await open();
    screen.run.open('task-1');
    expect(screen.state.drawerOpen()).toBe(true);
    expect(screen.state.approval()).toBe(true);
    expect(screen.state.selected()?.facts?.map((f) => f.label)).toContain('Discount');
    await screen.run.act('REJECT');
    expect(screen.state.message()).toBe('Add a comment to reject a task');
    expect(screen.state.tasks().map((t) => t.id)).toContain('task-1');
  });

  it('approves a task; it moves to done today and the drawer closes', async () => {
    const { screen } = await open();
    const doneBefore = screen.state.chips()[2]!.count;
    screen.run.open('task-1');
    await screen.run.act('APPROVE');
    expect(screen.state.message()).toBe('Approve discount of 15%: approved.');
    expect(screen.state.drawerOpen()).toBe(false);
    expect(screen.state.tasks().map((t) => t.id)).not.toContain('task-1');
    expect(screen.state.chips()[2]!.count).toBe(doneBefore + 1);
  });

  it('rejects with a comment and completes a non-approval step', async () => {
    const { screen } = await open();
    screen.run.open('task-2');
    screen.state.comment.set('Address proof missing');
    await screen.run.act('REJECT');
    expect(screen.state.message()).toBe('Approve registration: rejected.');
    screen.run.open('task-3');
    expect(screen.state.approval()).toBe(false);
    await screen.run.act('COMPLETE');
    expect(screen.state.message()).toBe('Sign discharge summary: completed.');
  });

  it("shows only my role's tasks", async () => {
    const { screen } = await open('user-nurse', ['nurse']);
    expect((await screen.run.rows()).map((r) => r.task)).toEqual([
      'Review medication list',
      'Confirm ward transfer',
    ]);
  });
});
