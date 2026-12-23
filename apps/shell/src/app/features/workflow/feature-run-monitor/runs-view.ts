import type { RunDetail, RunStatus, RunSummary } from '@arkaa/core';
import type { FilterChip, StatusTone } from '@arkaa/ui';

/** Run statuses as words (DOC-007 08d); status codes are never shown. */
const STATUS_TEXT: Record<RunStatus, string> = {
  RUNNING: 'Running',
  WAITING: 'Waiting',
  FAILED: 'Failed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export function runStatusText(status: RunStatus): string {
  return STATUS_TEXT[status];
}

export function runTone(text: string): StatusTone {
  switch (text) {
    case 'Running':
      return 'doctor';
    case 'Waiting':
      return 'waiting';
    case 'Failed':
      return 'danger';
    case 'Completed':
      return 'done';
    default:
      return 'neutral';
  }
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today, 09:12", "Yesterday" or "5 Dec 2026", in the viewer's time zone. */
export function startedText(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days === 0) {
    const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    return `Today, ${time}`;
  }
  if (days === 1) return 'Yesterday';
  return at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The opened run in words for the drawer: status and each step with its tone. */
export function runDetailView(run: RunDetail) {
  const status = STATUS_TEXT[run.status];
  return {
    status,
    tone: runTone(status),
    steps: run.steps.map((s) => {
      const text = STATUS_TEXT[s.status];
      return { name: s.name, status: text, tone: runTone(text), error: s.error };
    }),
  };
}

/** One row of the Runs table. */
export interface RunRow {
  id: string;
  workflow: string;
  subject: string;
  step: string;
  started: string;
  status: string;
}

export function runRow(run: RunSummary, now = new Date()): RunRow {
  const ended = run.status === 'COMPLETED' || run.status === 'CANCELLED';
  return {
    id: run.id,
    workflow: run.workflow,
    subject: run.subject ?? '',
    step: ended ? (run.status === 'COMPLETED' ? 'Finished' : 'Stopped') : (run.currentStep ?? ''),
    started: startedText(run.startedAt, now),
    status: STATUS_TEXT[run.status],
  };
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** Quick filters per DOC-007 08d: today's runs, then the statuses that need attention. */
export function runChips(all: readonly RunSummary[], now = new Date()): FilterChip[] {
  const count = (s: RunStatus) => all.filter((r) => r.status === s).length;
  return [
    {
      id: 'TODAY',
      label: 'Today',
      count: all.filter((r) => sameDay(new Date(r.startedAt), now)).length,
    },
    { id: 'RUNNING', label: 'Running', count: count('RUNNING') },
    { id: 'WAITING', label: 'Waiting', count: count('WAITING') },
    { id: 'FAILED', label: 'Failed', count: count('FAILED') },
  ];
}

/** Applies a chip: "TODAY" keeps today's runs, a status keeps that status, "" keeps all. */
export function applyChip(
  all: readonly RunSummary[],
  chip: string,
  now = new Date(),
): RunSummary[] {
  if (!chip) return [...all];
  if (chip === 'TODAY') return all.filter((r) => sameDay(new Date(r.startedAt), now));
  return all.filter((r) => r.status === chip);
}

/** Search by workflow, subject (patient or bill) or current step, case ignored. */
export function matchesRun(run: RunSummary, text: string): boolean {
  const term = text.trim().toLowerCase();
  if (!term) return true;
  return [run.workflow, run.subject ?? '', run.currentStep ?? ''].some((v) =>
    v.toLowerCase().includes(term),
  );
}
