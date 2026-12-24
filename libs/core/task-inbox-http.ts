import type { HttpCall, HttpSend } from './organisation-http';
import {
  TaskInboxApi,
  TaskInboxError,
  type TaskAction,
  type TaskActor,
  type TaskStatus,
  type WorkflowTask,
} from './task-inbox';

/**
 * HUB-S04 on the CORE-039 task inbox of the workflow service: open tasks assigned to the caller
 * (USER) or to one of their confirmed roles (ROLE), and the decision on one task. The service
 * returns only the task id, kind and due time, so no subject, facts or requester are shown, and
 * nothing patient-related reaches the browser. Every refusal of a decision answers 404, which
 * reads as "can no longer be changed". Tasks closed today are those decided in this session;
 * the service keeps no list of them for the caller.
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
export const MAX_COMMENT = 1000;

const RESULT: Record<TaskAction, TaskStatus> = {
  APPROVE: 'APPROVED',
  REJECT: 'REJECTED',
  COMPLETE: 'COMPLETED',
};

type Body = Record<string, unknown>;
type Assignment = 'USER' | 'ROLE';

function task(item: Body, assignment: Assignment, actor: TaskActor): WorkflowTask {
  const approval = item['kind'] === 'APPROVAL';
  return {
    id: String(item['id'] ?? ''),
    // The page offers Approve and Reject for a title starting with "Approve".
    title: approval ? 'Approve request' : 'Task to complete',
    workflow: approval ? 'Approval' : 'Task',
    assignee: assignment === 'USER' ? actor.userId : null,
    role: null,
    forLabel: null,
    dueAt: String(item['dueAt'] ?? ''),
    status: 'OPEN',
    comment: null,
    subject: null,
    facts: [],
    requestedBy: null,
    closedAt: null,
  };
}

export class HttpTaskInboxApi extends TaskInboxApi {
  private readonly listed = new Map<string, WorkflowTask>();
  private readonly closed: WorkflowTask[] = [];

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(path: string): string {
    return `${this.apiBaseUrl}workflow/v1/tasks${path}`;
  }

  private async call(call: HttpCall): Promise<Body> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return (reply.body ?? {}) as Body;
    if (reply.status === 404) throw new TaskInboxError('not-found');
    if (reply.status === 403) throw new TaskInboxError('not-allowed');
    throw new Error(`Workflow service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  private async list(assignment: Assignment, actor: TaskActor): Promise<WorkflowTask[]> {
    const tasks: WorkflowTask[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const query: string =
        `?assignment=${assignment}&limit=${PAGE_SIZE}` +
        (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
      const body = await this.call({ method: 'GET', url: this.url(query) });
      const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
      tasks.push(...items.map((item) => task(item, assignment, actor)));
      cursor = typeof body['nextCursor'] === 'string' ? body['nextCursor'] : null;
      if (!cursor) break;
    }
    return tasks;
  }

  async myTasks(actor: TaskActor): Promise<WorkflowTask[]> {
    const [mine, team] = await Promise.all([this.list('USER', actor), this.list('ROLE', actor)]);
    const byId = new Map<string, WorkflowTask>();
    // A task assigned both to me and to my role reads as assigned to me.
    for (const t of [...team, ...mine]) byId.set(t.id, t);
    const tasks = [...byId.values()].sort(
      (a, b) => a.dueAt.localeCompare(b.dueAt) || a.id.localeCompare(b.id),
    );
    this.listed.clear();
    tasks.forEach((t) => this.listed.set(t.id, t));
    return tasks.map((t) => ({ ...t }));
  }

  async doneToday(): Promise<WorkflowTask[]> {
    const today = new Date().toDateString();
    return this.closed
      .filter((t) => !!t.closedAt && new Date(t.closedAt).toDateString() === today)
      .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
      .map((t) => ({ ...t }));
  }

  async act(id: string, action: TaskAction, _actor: TaskActor, comment?: string) {
    const text = comment?.trim() ?? '';
    if (action === 'REJECT' && !text) throw new TaskInboxError('comment-required');
    if (text.length > MAX_COMMENT) throw new TaskInboxError('comment-too-long');
    const known = this.listed.get(id);
    if (!known) throw new TaskInboxError('not-found');
    await this.call({
      method: 'POST',
      url: this.url(`/${encodeURIComponent(id)}/decision`),
      body: { decision: action, comment: text || null },
    });
    const done: WorkflowTask = {
      ...known,
      status: RESULT[action],
      comment: text || null,
      closedAt: new Date().toISOString(),
    };
    this.listed.delete(id);
    this.closed.push(done);
    return { ...done };
  }
}
