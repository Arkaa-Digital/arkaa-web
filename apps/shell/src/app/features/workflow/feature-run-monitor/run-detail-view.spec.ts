import { type RunDetail } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { dataFacts, failureNotice, runSubtitle, stepRows } from './run-detail-view';

const now = new Date('2026-12-23T12:00:00');
const run = (over: Partial<RunDetail> = {}): RunDetail =>
  ({
    id: 'run-4',
    workflow: 'Patient registration approval',
    status: 'FAILED',
    startedAt: '2026-12-23T10:05:00',
    version: 2,
    attempt: 1,
    subject: 'Synthetic Patient B',
    steps: [
      { name: 'Receive registration', status: 'COMPLETED', at: '2026-12-23T10:05:02', error: null },
      {
        name: 'Check duplicates',
        status: 'FAILED',
        at: '2026-12-23T10:05:03',
        error: 'Duplicate check did not answer',
      },
    ],
    payload: { orderId: 'ORD-run-4', patient: { name: 'Synthetic Patient', uhid: 'UH-0000' } },
    patientFields: ['patient.name', 'patient.uhid'],
    ...over,
  }) as RunDetail;

describe('run detail view (DOC-007 08e)', () => {
  it('describes the run in words with subject, start and version', () => {
    expect(runSubtitle(run(), now)).toBe(
      'For Synthetic Patient B · started Today, 10:05 · version 2',
    );
    expect(runSubtitle(run({ subject: null }), now)).toBe('Started Today, 10:05 · version 2');
  });

  it('lists the step history with time, step, result in words and who ran it', () => {
    const rows = stepRows(run());
    expect(rows.map((r) => [r.time, r.step, r.result, r.by])).toEqual([
      ['10:05:02', 'Receive registration', 'Done', 'System'],
      ['10:05:03', 'Check duplicates', 'Failed', 'System'],
    ]);
  });

  it('explains where a failed run stopped and what to do', () => {
    expect(failureNotice(run())).toEqual({
      title: 'Stopped at "Check duplicates"',
      text: 'Duplicate check did not answer. Retry the step when the service is back.',
    });
    expect(failureNotice(run({ status: 'RUNNING' }))).toBeNull();
  });

  it('shows received data masked and never shows internal codes', () => {
    const facts = dataFacts(run());
    expect(facts.map((f) => f.label)).toEqual(['Patient', 'UHID']);
    expect(facts.some((f) => f.value.includes('Synthetic') || f.value.includes('UH-0000'))).toBe(
      false,
    );
    expect(JSON.stringify(facts)).not.toContain('ORD-');
  });
});
