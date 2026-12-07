import { describe, expect, it } from 'vitest';
import { InMemoryTaskInboxApi, TaskInboxError } from './task-inbox';

const me = { userId: 'user-1', roles: ['nurse'] };

async function rejects(action: Promise<unknown>, code: string) {
  const error = await action.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TaskInboxError);
  expect((error as TaskInboxError).code).toBe(code);
}

describe('InMemoryTaskInboxApi (HUB-S04)', () => {
  it('lists open tasks assigned to me or one of my roles, soonest due first', async () => {
    const tasks = await new InMemoryTaskInboxApi().myTasks(me);
    expect(tasks.length).toBeGreaterThan(1);
    expect(tasks.every((t) => t.assignee === 'user-1' || me.roles.includes(t.role ?? ''))).toBe(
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

  it('a rejection needs a comment', async () => {
    const api = new InMemoryTaskInboxApi();
    const [task] = await api.myTasks(me);
    await rejects(api.act(task!.id, 'REJECT', me), 'comment-required');
    await rejects(api.act(task!.id, 'REJECT', me, '   '), 'comment-required');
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
