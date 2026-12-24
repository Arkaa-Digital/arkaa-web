import type { PipelineSummary, WorkflowStatus, WorkflowSummary } from '@arkaa/core';
import type { FilterChip, StatusTone } from '@arkaa/ui';

/** Readable areas for the workflow list (DOC-007 08); module codes are never shown. */
const AREAS: Record<string, string> = {
  PAT: 'Patients',
  BIL: 'Billing',
  OPD: 'Outpatients',
  IPD: 'Admissions and beds',
  LAB: 'Laboratory',
  PHR: 'Pharmacy',
  INV: 'Purchasing and stock',
  PIPELINE: 'Data pipelines',
};

/** Library entries for live pipelines (CORE-041) carry this module and id prefix. */
export const PIPELINE_MODULE = 'PIPELINE';
export const PIPELINE_ID = 'pipeline:';

/** A live pipeline as a library entry: name in words; Active once a version is published. */
export function pipelineSummary(p: PipelineSummary): WorkflowSummary {
  return {
    id: `${PIPELINE_ID}${p.code}`,
    name: areaLabel(p.code),
    module: PIPELINE_MODULE,
    status: p.publishedVersion ? 'PUBLISHED' : 'DRAFT',
    version: p.latestVersion,
    lastRun: null,
  };
}

export function areaLabel(code: string): string {
  const known = AREAS[code];
  if (known) return known;
  const words = code
    .replace(/[-_.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const STATUS_TEXT: Record<WorkflowStatus, string> = {
  PUBLISHED: 'Active',
  TESTED: 'Tested',
  DRAFT: 'Draft',
  RETIRED: 'Retired',
};

export function workflowTone(status: string): StatusTone {
  switch (status) {
    case 'Active':
      return 'done';
    case 'Tested':
      return 'waiting';
    default:
      return 'neutral';
  }
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today, 09:12", "Yesterday", "5 Dec 2026" or "Never", in the viewer's time zone. */
export function lastRunText(iso: string | null, now = new Date()): string {
  if (!iso) return 'Never';
  const at = new Date(iso);
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days === 0) {
    const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    return `Today, ${time}`;
  }
  if (days === 1) return 'Yesterday';
  return at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** One row of the workflow library table. */
export interface WorkflowRow {
  id: string;
  name: string;
  area: string;
  steps: number | string;
  lastRun: string;
  status: string;
}

export function workflowRow(w: WorkflowSummary, now = new Date()): WorkflowRow {
  return {
    id: w.id,
    name: w.name,
    area: areaLabel(w.module),
    steps: w.steps ?? '',
    // The pipeline list carries no run times; runs are on the Runs screen.
    lastRun: w.module === PIPELINE_MODULE ? '' : lastRunText(w.lastRun, now),
    status: STATUS_TEXT[w.status],
  };
}

/** Quick status filters with counts; a status nobody uses is left out. */
export function statusChips(all: readonly WorkflowSummary[]): FilterChip[] {
  const order: WorkflowStatus[] = ['PUBLISHED', 'TESTED', 'DRAFT', 'RETIRED'];
  return [
    { id: '', label: 'All', count: all.length },
    ...order
      .map((s) => ({
        id: s,
        label: STATUS_TEXT[s],
        count: all.filter((w) => w.status === s).length,
      }))
      .filter((chip) => chip.count > 0),
  ];
}
