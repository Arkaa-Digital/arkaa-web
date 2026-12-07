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
}

export interface TaskActor {
  userId: string;
  roles: string[];
}

export type TaskInboxErrorCode = 'not-found' | 'not-allowed' | 'comment-required';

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

const mine = (task: WorkflowTask, actor: TaskActor) =>
  task.assignee === actor.userId || (task.role !== null && actor.roles.includes(task.role));

/** Port for HUB-S04; WEB-008 provides the HTTP adapter from CORE-028. */
export abstract class TaskInboxApi {
  /** Open tasks assigned to the user or one of their roles, soonest due first. */
  abstract myTasks(actor: TaskActor): Promise<WorkflowTask[]>;
  /** A rejection needs a comment. */
  abstract act(
    id: string,
    action: TaskAction,
    actor: TaskActor,
    comment?: string,
  ): Promise<WorkflowTask>;
}

function seed(
  id: string,
  title: string,
  assignee: string | null,
  role: string | null,
  dueAt: string,
): WorkflowTask {
  return {
    id,
    title,
    workflow: 'Discharge summary export',
    assignee,
    role,
    dueAt,
    status: 'OPEN',
    comment: null,
  };
}

/** Synthetic tasks only, kept per adapter instance. */
@Injectable()
export class InMemoryTaskInboxApi extends TaskInboxApi {
  private readonly store: WorkflowTask[] = [
    seed('task-3', 'Confirm ward transfer', null, 'nurse', '2026-12-07T16:00:00Z'),
    seed('task-1', 'Approve discharge summary', 'user-1', null, '2026-12-07T10:00:00Z'),
    seed('task-2', 'Review medication list', null, 'nurse', '2026-12-07T12:00:00Z'),
    seed('task-4', 'Sign invoice batch', null, 'billing', '2026-12-07T11:00:00Z'),
  ];

  async myTasks(actor: TaskActor) {
    return this.store
      .filter((t) => t.status === 'OPEN' && mine(t, actor))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
      .map((t) => ({ ...t }));
  }

  async act(id: string, action: TaskAction, actor: TaskActor, comment?: string) {
    const task = this.store.find((t) => t.id === id);
    if (!task) throw new TaskInboxError('not-found');
    if (task.status !== 'OPEN' || !mine(task, actor)) throw new TaskInboxError('not-allowed');
    const text = comment?.trim() ?? '';
    if (action === 'REJECT' && !text) throw new TaskInboxError('comment-required');
    task.status = RESULT[action];
    task.comment = text || null;
    return { ...task };
  }
}
