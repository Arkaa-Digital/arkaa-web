import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryTaskInboxApi, TaskInboxError } from './task-inbox';

const me = { userId: 'user-billing-manager', roles: ['billing-manager', 'front-office'] };

async function rejects(action: Promise<unknown>, code: string) {
  const error = await action.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TaskInboxError);
  expect((error as TaskInboxError).code).toBe(code);
}

describe('InMemoryTaskInboxApi (HUB-S04)', () => {
  afterEach(() => vi.useRealTimers());

  it('keeps the end-of-day task after the 18 minute one late at night', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 23, 50), toFake: ['Date'] });
    const tasks = await new InMemoryTaskInboxApi().myTasks(me);
    const order = tasks.map((t) => t.id);
    expect(order.indexOf('task-1')).toBeLessThan(order.indexOf('task-3'));
  });

  it('lists open tasks assigned to me or one of my roles, soonest due first', async () => {
    const tasks = await new InMemoryTaskInboxApi().myTasks(me);
    expect(tasks.length).toBeGreaterThan(1);
    expect(tasks.every((t) => t.assignee === me.userId || me.roles.includes(t.role ?? ''))).toBe(
      true,
    );
    expect([...tasks].sort((a, b) => a.dueAt.localeCompare(b.dueAt))).toEqual(tasks);
    expect(tasks.every((t) => t.status === 'OPEN')).toBe(true);
  });

  it('hides tasks of other users and roles', async () => {
    const tasks = await new InMemoryTaskInboxApi().myTasks({ userId: 'user-9', roles: [] });
    expect(tasks).toEqual([]);
  });

  it('approves, completes and rejects with a comment; the task leaves the inbox', async () => {
    const api = new InMemoryTaskInboxApi();
    const [first, second, third] = await api.myTasks(me);
    expect((await api.act(first!.id, 'APPROVE', me, 'Checked')).status).toBe('APPROVED');
    expect((await api.act(second!.id, 'COMPLETE', me)).status).toBe('COMPLETED');
    const rejected = await api.act(third!.id, 'REJECT', me, ' Missing signature ');
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.comment).toBe('Missing signature');
    expect((await api.myTasks(me)).map((t) => t.id)).not.toContain(first!.id);
  });

  it('counts what I closed today, latest first, and adds a task when I close it', async () => {
    const api = new InMemoryTaskInboxApi();
    const before = await api.doneToday(me);
    expect(before.every((t) => t.status !== 'OPEN')).toBe(true);
    const [task] = await api.myTasks(me);
    await api.act(task!.id, 'APPROVE', me);
    const after = await api.doneToday(me);
    expect(after.length).toBe(before.length + 1);
    expect(after[0]!.id).toBe(task!.id);
    expect(await api.doneToday({ userId: 'user-9', roles: [] })).toEqual([]);
  });

  it('a requester never sees or decides their own request; another holder of the role does', async () => {
    const api = new InMemoryTaskInboxApi();
    expect((await api.myTasks(me)).map((t) => t.id)).not.toContain('task-6');
    await rejects(api.act('task-6', 'APPROVE', me), 'not-allowed');
    await rejects(api.act('task-6', 'REJECT', me, 'No'), 'not-allowed');
    const colleague = { userId: 'user-billing-2', roles: ['billing-manager'] };
    expect((await api.myTasks(colleague)).map((t) => t.id)).toContain('task-6');
    expect((await api.act('task-6', 'APPROVE', colleague)).status).toBe('APPROVED');
  });

  it('a rejection needs a comment', async () => {
    const api = new InMemoryTaskInboxApi();
    const [task] = await api.myTasks(me);
    await rejects(api.act(task!.id, 'REJECT', me), 'comment-required');
    await rejects(api.act(task!.id, 'REJECT', me, '   '), 'comment-required');
  });

  it('a comment is at most 1000 characters, as the task inbox accepts', async () => {
    const api = new InMemoryTaskInboxApi();
    const [task] = await api.myTasks(me);
    await rejects(api.act(task!.id, 'REJECT', me, 'x'.repeat(1001)), 'comment-too-long');
    expect((await api.act(task!.id, 'REJECT', me, 'x'.repeat(1000))).status).toBe('REJECTED');
  });

  it('refuses unknown, closed and foreign tasks', async () => {
    const api = new InMemoryTaskInboxApi();
    const [task] = await api.myTasks(me);
    await rejects(api.act('missing', 'COMPLETE', me), 'not-found');
    await rejects(api.act(task!.id, 'COMPLETE', { userId: 'user-9', roles: [] }), 'not-allowed');
    await api.act(task!.id, 'COMPLETE', me);
    await rejects(api.act(task!.id, 'COMPLETE', me), 'not-allowed');
  });
});
