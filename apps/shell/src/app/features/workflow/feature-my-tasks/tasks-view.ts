import type { TaskActor, TaskStatus, WorkflowTask } from '@arkaa/core';
import type { FilterChip, StatusTone } from '@arkaa/ui';

/** Task statuses as words (DOC-007 08f); status codes are never shown. */
const STATUS_TEXT: Record<TaskStatus, string> = {
  OPEN: 'Open',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  COMPLETED: 'Completed',
};

const overdue = (task: WorkflowTask, now: Date) =>
  task.status === 'OPEN' && new Date(task.dueAt).getTime() < now.getTime();

export function taskStatusText(task: WorkflowTask, now = new Date()): string {
  return overdue(task, now) ? 'Overdue' : STATUS_TEXT[task.status];
}

export function taskTone(text: string): StatusTone {
  switch (text) {
    case 'Open':
      return 'waiting';
    case 'Overdue':
    case 'Rejected':
      return 'danger';
    case 'Approved':
    case 'Completed':
      return 'done';
    default:
      return 'neutral';
  }
}

const span = (ms: number) => {
  const mins = Math.max(1, Math.round(ms / 60_000));
  if (mins < 60) return `${mins} min`;
  const hours = Math.round(mins / 60);
  return `${hours} h`;
};

const clock = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "In 18 min", "Overdue 5 min", "Today, 17:00", "Tomorrow, 09:00" or "5 Dec 2026". */
export function dueText(iso: string, now = new Date()): string {
  const due = new Date(iso);
  const left = due.getTime() - now.getTime();
  if (left < 0) return `Overdue ${span(-left)}`;
  if (left < 60 * 60_000) return `In ${span(left)}`;
  if (due.toDateString() === now.toDateString()) return `Today, ${clock(due)}`;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (due.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${clock(due)}`;
  return due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Who the task waits on, in words: "Assigned to you" or the role's display name. */
export function forText(task: WorkflowTask, actor: TaskActor): string {
  if (task.assignee && task.assignee === actor.userId) return 'Assigned to you';
  return task.forLabel ?? 'Your team';
}

/** One row of the My tasks table. */
export interface TaskRow {
  id: string;
  task: string;
  workflow: string;
  for: string;
  due: string;
  status: string;
}

export function taskRow(task: WorkflowTask, actor: TaskActor, now = new Date()): TaskRow {
  return {
    id: task.id,
    task: task.title,
    workflow: task.workflow,
    for: forText(task, actor),
    due: task.status === 'OPEN' ? dueText(task.dueAt, now) : 'Done',
    status: taskStatusText(task, now),
  };
}

/** Quick filters per DOC-007 08f: open, overdue and done today, with counts. */
export function taskChips(
  open: readonly WorkflowTask[],
  done: readonly WorkflowTask[],
  now = new Date(),
): FilterChip[] {
  return [
    { id: 'OPEN', label: 'Open', count: open.length },
    { id: 'OVERDUE', label: 'Overdue', count: open.filter((t) => overdue(t, now)).length },
    { id: 'DONE', label: 'Done today', count: done.length },
  ];
}

/** Applies a chip: open tasks, the overdue ones, or the ones closed today. */
export function applyTaskChip(
  open: readonly WorkflowTask[],
  done: readonly WorkflowTask[],
  chip: string,
  now = new Date(),
): WorkflowTask[] {
  if (chip === 'OVERDUE') return open.filter((t) => overdue(t, now));
  if (chip === 'DONE') return [...done];
  return [...open];
}

/** Search by task, workflow or subject (patient or bill), case ignored. */
export function matchesTask(task: WorkflowTask, text: string): boolean {
  const term = text.trim().toLowerCase();
  if (!term) return true;
  return [task.title, task.workflow, task.subject ?? ''].some((v) =>
    v.toLowerCase().includes(term),
  );
}
