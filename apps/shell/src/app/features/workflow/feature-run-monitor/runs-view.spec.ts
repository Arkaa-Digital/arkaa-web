import { describe, expect, it } from 'vitest';
import type { RunStatus, RunSummary } from '@arkaa/core';
import { applyChip, matchesRun, runChips, runDetailView, runRow, runTone } from './runs-view';

const run = (
  status: RunStatus,
  startedAt = '2026-12-23T10:12:00',
  currentStep: string | null = 'Billing officer approves',
): RunSummary => ({
  id: `run-${status}`,
  workflow: 'Bill discount approval',
  version: 1,
  status,
  startedAt,
  triggerEventId: 'evt-1',
  attempt: 1,
  subject: 'Bill 2041, Synthetic Patient',
  currentStep,
});

const now = new Date('2026-12-23T11:00:00');

describe('workflow runs view (DOC-007 08d)', () => {
  it('shows status, step and start time as words, never codes', () => {
    expect(runRow(run('WAITING'), now)).toEqual({
      id: 'run-WAITING',
      workflow: 'Bill discount approval',
      subject: 'Bill 2041, Synthetic Patient',
      step: 'Billing officer approves',
      started: 'Today, 10:12',
      status: 'Waiting',
    });
    expect(runRow(run('COMPLETED', '2026-12-23T09:31:00', null), now).step).toBe('Finished');
    expect(runRow(run('CANCELLED', '2026-12-23T09:31:00', null), now).step).toBe('Stopped');
    expect(runRow({ ...run('RUNNING'), subject: null }, now).subject).toBe('');
  });

  it('gives each status its tone', () => {
    expect(runTone('Running')).toBe('doctor');
    expect(runTone('Waiting')).toBe('waiting');
    expect(runTone('Failed')).toBe('danger');
    expect(runTone('Completed')).toBe('done');
    expect(runTone('Cancelled')).toBe('neutral');
  });

  it('counts today, running, waiting and failed runs and filters by chip', () => {
    const all = [
      run('WAITING'),
      run('FAILED'),
      run('RUNNING'),
      run('COMPLETED', '2026-12-22T09:00:00', null),
    ];
    expect(runChips(all, now).map((c) => [c.label, c.count])).toEqual([
      ['Today', 3],
      ['Running', 1],
      ['Waiting', 1],
      ['Failed', 1],
    ]);
    expect(applyChip(all, 'TODAY', now)).toHaveLength(3);
    expect(applyChip(all, 'FAILED', now).map((r) => r.status)).toEqual(['FAILED']);
    expect(applyChip(all, '', now)).toHaveLength(4);
  });

  it('searches by workflow, patient or bill', () => {
    expect(matchesRun(run('WAITING'), 'bill 2041')).toBe(true);
    expect(matchesRun(run('WAITING'), 'DISCOUNT')).toBe(true);
    expect(matchesRun(run('WAITING'), 'pharmacy')).toBe(false);
    expect(matchesRun(run('WAITING'), '  ')).toBe(true);
  });
});

describe('run detail view (DOC-007 08e)', () => {
  it('describes the run and each step in words with tones', () => {
    const view = runDetailView({
      ...run('FAILED'),
      steps: [
        { name: 'Receive registration', status: 'COMPLETED', at: '', error: null },
        { name: 'Check duplicates', status: 'FAILED', at: '', error: 'Did not answer' },
      ],
      payload: {},
      patientFields: [],
    });
    expect(view.status).toBe('Failed');
    expect(view.tone).toBe('danger');
    expect(view.steps).toEqual([
      { name: 'Receive registration', status: 'Completed', tone: 'done', error: null },
      { name: 'Check duplicates', status: 'Failed', tone: 'danger', error: 'Did not answer' },
    ]);
  });
});
