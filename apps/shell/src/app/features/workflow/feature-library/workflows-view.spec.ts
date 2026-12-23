import { describe, expect, it } from 'vitest';
import type { WorkflowSummary } from '@arkaa/core';
import { areaLabel, lastRunText, statusChips, workflowRow, workflowTone } from './workflows-view';

const wf = (status: WorkflowSummary['status'], lastRun: string | null = null): WorkflowSummary => ({
  id: `wf-${status}`,
  name: `Workflow ${status}`,
  module: 'BIL',
  status,
  version: 1,
  steps: 3,
  lastRun,
});

describe('workflow library view (DOC-007 08)', () => {
  it('shows areas and statuses as words, never codes', () => {
    expect(areaLabel('BIL')).toBe('Billing');
    expect(areaLabel('IPD')).toBe('Admissions and beds');
    expect(areaLabel('NEW_AREA')).toBe('New area');
    const row = workflowRow(wf('PUBLISHED'), new Date('2026-12-23T10:00:00'));
    expect(row).toMatchObject({ area: 'Billing', status: 'Active', steps: 3, lastRun: 'Never' });
    expect(workflowRow(wf('DRAFT')).status).toBe('Draft');
    expect(workflowRow(wf('TESTED')).status).toBe('Tested');
    expect(workflowRow(wf('RETIRED')).status).toBe('Retired');
  });

  it('gives active workflows the done tone and drafts a neutral one', () => {
    expect(workflowTone('Active')).toBe('done');
    expect(workflowTone('Tested')).toBe('waiting');
    expect(workflowTone('Draft')).toBe('neutral');
  });

  it('reads the last run as today, yesterday, a date or never', () => {
    const now = new Date('2026-12-23T10:00:00');
    expect(lastRunText(null, now)).toBe('Never');
    expect(lastRunText(new Date('2026-12-23T09:12:00').toISOString(), now)).toBe('Today, 09:12');
    expect(lastRunText(new Date('2026-12-22T18:00:00').toISOString(), now)).toBe('Yesterday');
    expect(lastRunText(new Date('2026-12-05T10:15:00').toISOString(), now)).toBe('5 Dec 2026');
  });

  it('counts workflows per status for the quick filters', () => {
    const all = [wf('PUBLISHED'), wf('DRAFT'), wf('TESTED')];
    expect(statusChips(all)).toEqual([
      { id: '', label: 'All', count: 3 },
      { id: 'PUBLISHED', label: 'Active', count: 1 },
      { id: 'TESTED', label: 'Tested', count: 1 },
      { id: 'DRAFT', label: 'Draft', count: 1 },
    ]);
  });
});
