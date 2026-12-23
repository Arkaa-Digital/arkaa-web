import type { WorkflowTask } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import {
  applyTaskChip,
  dueText,
  forText,
  matchesTask,
  taskChips,
  taskRow,
  taskTone,
} from './tasks-view';

const now = new Date(2026, 11, 23, 10, 0);
const at = (h: number, m = 0, day = 23) => new Date(2026, 11, day, h, m).toISOString();
const me = { userId: 'user-1', roles: ['billing-manager'] };

function task(over: Partial<WorkflowTask>): WorkflowTask {
  return {
    id: 't-1',
    title: 'Approve discount of 15%',
    workflow: 'Bill discount approval',
    assignee: null,
    role: 'billing-manager',
    forLabel: 'Billing officer',
    dueAt: at(10, 18),
    status: 'OPEN',
    comment: null,
    subject: 'Bill 2041, Imran Shaikh',
    ...over,
  };
}

describe('My tasks view (DOC-007 08f)', () => {
  it('says when a task is due in words', () => {
    expect(dueText(at(10, 18), now)).toBe('In 18 min');
    expect(dueText(at(9, 55), now)).toBe('Overdue 5 min');
    expect(dueText(at(7, 0), now)).toBe('Overdue 3 h');
    expect(dueText(at(17, 0), now)).toBe('Today, 17:00');
    expect(dueText(at(9, 0, 24), now)).toBe('Tomorrow, 09:00');
    expect(dueText(at(9, 0, 30), now)).toBe('30 Dec 2026');
  });

  it('names who the task is for without role codes', () => {
    expect(forText(task({}), me)).toBe('Billing officer');
    expect(forText(task({ assignee: 'user-1', role: null }), me)).toBe('Assigned to you');
    expect(forText(task({ forLabel: null }), me)).toBe('Your team');
  });

  it('shows statuses as words with tones; overdue open tasks are marked', () => {
    expect(taskRow(task({}), me, now)).toEqual({
      id: 't-1',
      task: 'Approve discount of 15%',
      workflow: 'Bill discount approval',
      for: 'Billing officer',
      due: 'In 18 min',
      status: 'Open',
    });
    expect(taskRow(task({ dueAt: at(9, 55) }), me, now).status).toBe('Overdue');
    expect(taskRow(task({ status: 'APPROVED' }), me, now)).toMatchObject({
      due: 'Done',
      status: 'Approved',
    });
    expect(taskTone('Open')).toBe('waiting');
    expect(taskTone('Overdue')).toBe('danger');
    expect(taskTone('Approved')).toBe('done');
  });

  it('counts and filters open, overdue and done today', () => {
    const open = [task({}), task({ id: 't-2', dueAt: at(9, 55) })];
    const done = [task({ id: 't-3', status: 'COMPLETED' })];
    expect(taskChips(open, done, now).map((c) => `${c.label} ${c.count}`)).toEqual([
      'Open 2',
      'Overdue 1',
      'Done today 1',
    ]);
    expect(applyTaskChip(open, done, 'OVERDUE', now).map((t) => t.id)).toEqual(['t-2']);
    expect(applyTaskChip(open, done, 'DONE', now).map((t) => t.id)).toEqual(['t-3']);
    expect(applyTaskChip(open, done, 'OPEN', now)).toHaveLength(2);
  });

  it('searches by task, workflow or subject', () => {
    expect(matchesTask(task({}), 'imran')).toBe(true);
    expect(matchesTask(task({}), 'discount approval')).toBe(true);
    expect(matchesTask(task({}), 'ward')).toBe(false);
    expect(matchesTask(task({}), ' ')).toBe(true);
  });
});
