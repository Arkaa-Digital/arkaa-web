import { maskPayload, type RunDetail, type RunStatus } from '@arkaa/core';
import { type StatusTone } from '@arkaa/ui';
import { runTone, startedText } from './runs-view';

/** Step results in words as DOC-007 08e shows them. */
const STEP_TEXT: Record<RunStatus, string> = {
  RUNNING: 'Running',
  WAITING: 'Waiting',
  FAILED: 'Failed',
  COMPLETED: 'Done',
  CANCELLED: 'Cancelled',
};

/** Field names shown for known payload fields; anything else is humanised. */
const LABELS: Record<string, string> = { name: 'Patient', uhid: 'UHID', mobile: 'Mobile' };

/** Header line under the workflow name: who it is for, when it started, which version. */
export function runSubtitle(run: RunDetail, now = new Date()): string {
  const started = startedText(run.startedAt, now);
  const rest = `${started} · version ${run.version}`;
  return run.subject ? `For ${run.subject} · started ${rest}` : `Started ${rest}`;
}

export interface StepRow {
  key: string;
  time: string;
  step: string;
  result: string;
  tone: StatusTone;
  by: string;
}

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

/** Step history rows, oldest first; steps are run by the system until human tasks land (CORE-017). */
export function stepRows(run: RunDetail): StepRow[] {
  return run.steps.map((s, i) => {
    const result = STEP_TEXT[s.status];
    return {
      key: `${i}`,
      time: clock(s.at),
      step: s.name,
      result,
      tone: s.status === 'COMPLETED' ? 'success' : runTone(result),
      by: 'System',
    };
  });
}

/** Where a failed run stopped and what the user can do; null when the run has not failed. */
export function failureNotice(run: RunDetail): { title: string; text: string } | null {
  if (run.status !== 'FAILED') return null;
  const step = run.steps.find((s) => s.status === 'FAILED');
  if (!step) return { title: 'This run stopped', text: 'Retry the step to continue.' };
  const reason = step.error ? `${step.error}. ` : '';
  return {
    title: `Stopped at "${step.name}"`,
    text: `${reason}Retry the step when the service is back.`,
  };
}

const humanise = (key: string) =>
  LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

/**
 * BR-HUB-06: the received data as label/value pairs from the masked copy only. Reference fields
 * (keys "id" or ending in "Id") are internal codes and are left out.
 */
export function dataFacts(run: RunDetail): { label: string; value: string }[] {
  const facts: { label: string; value: string }[] = [];
  const walk = (node: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(node)) {
      if (/^id$|[a-z]Id$/.test(key)) continue;
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        walk(value as Record<string, unknown>);
      } else {
        facts.push({ label: humanise(key), value: String(value) });
      }
    }
  };
  walk(maskPayload(run.payload, run.patientFields));
  return facts;
}
