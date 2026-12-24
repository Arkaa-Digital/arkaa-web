import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { TaskInboxError } from './task-inbox';
import { HttpTaskInboxApi } from './task-inbox-http';

const BASE = '/api/';
const ME = { userId: 'user-1', roles: ['billing-manager'] };
const APPROVAL = {
  id: '0b6c3f0e-1d2a-4c55-9a51-2f1f0c1d9e01',
  kind: 'APPROVAL',
  dueAt: '2026-12-24T09:00:00Z',
};
const HUMAN = {
  id: '0b6c3f0e-1d2a-4c55-9a51-2f1f0c1d9e02',
  kind: 'HUMAN_TASK',
  dueAt: '2026-12-24T08:00:00Z',
};

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpTaskInboxApi(send, BASE) };
}

const listed = (user: unknown[], role: unknown[]): HttpReply[] => [
  { status: 200, body: { items: user } },
  { status: 200, body: { items: role } },
];

describe('HttpTaskInboxApi', () => {
  it('lists my tasks and my team tasks, soonest due first, in words and without patient data', async () => {
    const { api, calls } = fake(listed([APPROVAL], [HUMAN]));
    const tasks = await api.myTasks(ME);
    expect(calls.map((c) => c.url)).toEqual([
      '/api/workflow/v1/tasks?assignment=USER&limit=100',
      '/api/workflow/v1/tasks?assignment=ROLE&limit=100',
    ]);
    expect(tasks.map((t) => t.id)).toEqual([HUMAN.id, APPROVAL.id]);
    expect(tasks[1]).toMatchObject({
      title: 'Approve request',
      workflow: 'Approval',
      assignee: 'user-1',
      status: 'OPEN',
      subject: null,
      facts: [],
      requestedBy: null,
    });
    expect(tasks[0]).toMatchObject({ title: 'Task to complete', workflow: 'Task', assignee: null });
  });

  it('reads a task assigned to me and to my role once, as mine, and follows the next page', async () => {
    const { api, calls } = fake([
      // Both lists are read at once: USER page 1, ROLE, then USER page 2.
      { status: 200, body: { items: [APPROVAL], nextCursor: 'p 2' } },
      { status: 200, body: { items: [APPROVAL] } },
      { status: 200, body: { items: [] } },
    ]);
    const tasks = await api.myTasks(ME);
    expect(calls[2].url).toBe('/api/workflow/v1/tasks?assignment=USER&limit=100&cursor=p%202');
    expect(tasks).toHaveLength(1);
    expect(tasks[0].assignee).toBe('user-1');
  });

  it('records a decision and lists the task as closed today', async () => {
    const { api, calls } = fake([...listed([APPROVAL], []), { status: 204, body: null }]);
    await api.myTasks(ME);
    const done = await api.act(APPROVAL.id, 'APPROVE', ME, '  fine ');
    expect(calls[2]).toEqual({
      method: 'POST',
      url: `/api/workflow/v1/tasks/${APPROVAL.id}/decision`,
      body: { decision: 'APPROVE', comment: 'fine' },
    });
    expect(done).toMatchObject({ status: 'APPROVED', comment: 'fine' });
    expect((await api.doneToday()).map((t) => t.id)).toEqual([APPROVAL.id]);
  });

  it('sends no comment as null when none is given', async () => {
    const { api, calls } = fake([...listed([], [HUMAN]), { status: 204, body: null }]);
    await api.myTasks(ME);
    expect((await api.act(HUMAN.id, 'COMPLETE', ME)).status).toBe('COMPLETED');
    expect(calls[2].body).toEqual({ decision: 'COMPLETE', comment: null });
  });

  it('refuses a rejection without a comment, or a comment over 1000 characters, without a call', async () => {
    const { api, calls } = fake(listed([APPROVAL], []));
    await api.myTasks(ME);
    await expect(api.act(APPROVAL.id, 'REJECT', ME, '  ')).rejects.toEqual(
      new TaskInboxError('comment-required'),
    );
    await expect(api.act(APPROVAL.id, 'REJECT', ME, 'x'.repeat(1001))).rejects.toEqual(
      new TaskInboxError('comment-too-long'),
    );
    expect(calls).toHaveLength(2);
  });

  it('refuses a task it has not listed without a call', async () => {
    const { api, calls } = fake([]);
    await expect(api.act('other', 'APPROVE', ME)).rejects.toEqual(new TaskInboxError('not-found'));
    expect(calls).toHaveLength(0);
  });

  it('maps 404 to not found and 403 to not allowed, and keeps the task open', async () => {
    const { api } = fake([
      ...listed([APPROVAL], []),
      { status: 404, body: null },
      { status: 403, body: null },
    ]);
    await api.myTasks(ME);
    await expect(api.act(APPROVAL.id, 'APPROVE', ME)).rejects.toEqual(
      new TaskInboxError('not-found'),
    );
    await expect(api.act(APPROVAL.id, 'APPROVE', ME)).rejects.toEqual(
      new TaskInboxError('not-allowed'),
    );
    expect(await api.doneToday()).toEqual([]);
  });

  it('fails loudly on any other answer', async () => {
    const { api } = fake([
      { status: 500, body: null },
      { status: 200, body: { items: [] } },
    ]);
    await expect(api.myTasks(ME)).rejects.toThrow(/answered 500/);
  });
});
