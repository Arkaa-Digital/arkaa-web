import { Injectable } from '@angular/core';

/** HUB-S04 My Tasks. */
export type TaskStatus = 'OPEN' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
export type TaskAction = 'APPROVE' | 'REJECT' | 'COMPLETE';

export interface WorkflowTask {
  id: string;
  title: string;
  workflow: string;
  /** Assigned to one user, or to everyone holding a role. */
  assignee: string | null;
  role: string | null;
  dueAt: string;
  status: TaskStatus;
  comment: string | null;
  /** Who or what the task is about, e.g. "Bill 2041, Imran Shaikh". */
  subject?: string | null;
  /** Display name of the role the task waits on (DOC-007 08f "For"). */
  forLabel?: string | null;
  /** Facts shown before deciding (DOC-007 08g), in display order. */
  facts?: { label: string; value: string }[];
  /** User who raised the request; they never decide it themselves (CORE-017). */
  requestedBy?: string | null;
  /** When the task was approved, rejected or completed. */
  closedAt?: string | null;
}

export interface TaskActor {
  userId: string;
  roles: string[];
}

export type TaskInboxErrorCode =
  'not-found' | 'not-allowed' | 'comment-required' | 'comment-too-long';

export class TaskInboxError extends Error {
  constructor(readonly code: TaskInboxErrorCode) {
    super(code);
  }
}

const RESULT: Record<TaskAction, TaskStatus> = {
  APPROVE: 'APPROVED',
  REJECT: 'REJECTED',
  COMPLETE: 'COMPLETED',
};

/** Assigned to me or my role, and not raised by me: nobody decides their own request. */
const mine = (task: WorkflowTask, actor: TaskActor) =>
  task.requestedBy !== actor.userId &&
  (task.assignee === actor.userId || (task.role !== null && actor.roles.includes(task.role)));

/** Port for HUB-S04; WEB-008 provides the HTTP adapter from CORE-028. */
export abstract class TaskInboxApi {
  /** Open tasks assigned to the user or one of their roles, soonest due first. */
  abstract myTasks(actor: TaskActor): Promise<WorkflowTask[]>;
  /** Tasks of mine closed today, latest first. */
  abstract doneToday(actor: TaskActor): Promise<WorkflowTask[]>;
  /** A rejection needs a comment. */
  abstract act(
    id: string,
    action: TaskAction,
    actor: TaskActor,
    comment?: string,
  ): Promise<WorkflowTask>;
}

const minutes = (now: Date, n: number) => new Date(now.getTime() + n * 60_000).toISOString();
/** 23:59 today, or an hour from now when that is later, so seeded due order never flips at night. */
const endOfDay = (now: Date) =>
  new Date(
    Math.max(
      new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59).getTime(),
      now.getTime() + 60 * 60_000,
    ),
  ).toISOString();

function task(
  id: string,
  title: string,
  workflow: string,
  who: { assignee?: string; role?: string; forLabel?: string },
  dueAt: string,
  subject: string,
  facts: { label: string; value: string }[] = [],
  requestedBy: string | null = null,
): WorkflowTask {
  return {
    id,
    title,
    workflow,
    assignee: who.assignee ?? null,
    role: who.role ?? null,
    forLabel: who.forLabel ?? null,
    dueAt,
    status: 'OPEN',
    comment: null,
    subject,
    facts,
    requestedBy,
    closedAt: null,
  };
}

/** Synthetic tasks only (DOC-007 08f), dated from the adapter's start so the demo stays fresh. */
function seeds(now: Date): WorkflowTask[] {
  const billing = { role: 'billing-manager', forLabel: 'Billing officer' };
  const desk = { role: 'front-office', forLabel: 'Front desk lead' };
  const ward = { role: 'nurse', forLabel: 'Ward nurse' };
  const done = Array.from({ length: 7 }, (_, i) => ({
    ...task(
      `task-done-${i + 1}`,
      i % 2 ? 'Approve registration' : 'Approve discount',
      i % 2 ? 'Patient registration approval' : 'Bill discount approval',
      i % 2 ? desk : billing,
      minutes(now, -30 * (i + 1)),
      'Synthetic record',
    ),
    status: 'APPROVED' as const,
    closedAt: minutes(now, -10 * (i + 1)),
  })).filter((t) => new Date(t.closedAt).getDate() === now.getDate());
  return [
    task(
      'task-1',
      'Approve discount of 15%',
      'Bill discount approval',
      billing,
      minutes(now, 18),
      'Bill 2041, Imran Shaikh · ₹ 4,200',
      [
        { label: 'Bill', value: '2041, Imran Shaikh' },
        { label: 'Amount', value: '₹ 4,200' },
        { label: 'Discount', value: '15% (₹ 630)' },
        { label: 'Asked by', value: 'Priya Nair, front desk' },
      ],
    ),
    task(
      'task-2',
      'Approve registration',
      'Patient registration approval',
      desk,
      minutes(now, -5),
      'UHID 100357, Lata More',
      [
        { label: 'Patient', value: 'Lata More' },
        { label: 'Asked by', value: 'Front desk' },
      ],
    ),
    task(
      'task-3',
      'Sign discharge summary',
      'Discharge summary sign-off',
      { assignee: 'user-billing-manager' },
      endOfDay(now),
      'Meera Joshi, Ward 2',
      [{ label: 'Patient', value: 'Meera Joshi, Ward 2' }],
    ),
    task('task-4', 'Review medication list', 'Medication review', ward, minutes(now, 60), 'Ward 2'),
    task('task-5', 'Confirm ward transfer', 'Ward transfer', ward, minutes(now, 120), 'Ward 3'),
    task(
      'task-6',
      'Approve discount of 10%',
      'Bill discount approval',
      billing,
      minutes(now, 45),
      'Bill 2042, Synthetic Patient · ₹ 1,800',
      [{ label: 'Asked by', value: 'Billing officer' }],
      'user-billing-manager',
    ),
    ...done,
  ];
}

/** Synthetic tasks only, kept per adapter instance. */
@Injectable()
export class InMemoryTaskInboxApi extends TaskInboxApi {
  private readonly store: WorkflowTask[];

  constructor() {
    super();
    this.store = seeds(new Date());
  }

  async myTasks(actor: TaskActor) {
    return this.store
      .filter((t) => t.status === 'OPEN' && mine(t, actor))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
      .map((t) => ({ ...t }));
  }

  async doneToday(actor: TaskActor) {
    const today = new Date().toDateString();
    return this.store
      .filter(
        (t) =>
          t.status !== 'OPEN' &&
          mine(t, actor) &&
          !!t.closedAt &&
          new Date(t.closedAt).toDateString() === today,
      )
      .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
      .map((t) => ({ ...t }));
  }

  async act(id: string, action: TaskAction, actor: TaskActor, comment?: string) {
    const task = this.store.find((t) => t.id === id);
    if (!task) throw new TaskInboxError('not-found');
    if (task.status !== 'OPEN' || !mine(task, actor)) throw new TaskInboxError('not-allowed');
    const text = comment?.trim() ?? '';
    if (action === 'REJECT' && !text) throw new TaskInboxError('comment-required');
    if (text.length > 1000) throw new TaskInboxError('comment-too-long');
    task.status = RESULT[action];
    task.comment = text || null;
    task.closedAt = new Date().toISOString();
    return { ...task };
  }
}
