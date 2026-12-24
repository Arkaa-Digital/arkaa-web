import { Injectable } from '@angular/core';

/** HUB-S03 workflow run monitor. */
/** WAITING: the run is paused on a human task (CORE-017). */
export type RunStatus = 'RUNNING' | 'WAITING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface RunStep {
  name: string;
  status: RunStatus;
  at: string;
  error: string | null;
}

export interface RunSummary {
  id: string;
  workflow: string;
  version: number;
  status: RunStatus;
  startedAt: string;
  triggerEventId: string;
  attempt: number;
  /** What the run is about, in words (a bill, a patient, an admission); null when none. */
  subject: string | null;
  /** Name of the step in progress, or null once the run has ended. */
  currentStep: string | null;
}

export interface RunDetail extends RunSummary {
  steps: RunStep[];
  payload: Record<string, unknown>;
  /** Dotted paths of payload fields marked as patient data (BR-HUB-06). */
  patientFields: string[];
}

export type RunMonitorErrorCode = 'not-found' | 'not-allowed';

export class RunMonitorError extends Error {
  constructor(readonly code: RunMonitorErrorCode) {
    super(code);
  }
}

const MASK = '***';

/**
 * BR-HUB-06: a copy of the payload with every marked patient-data field masked. Only own data
 * properties are followed and replaced, so a path never reaches inherited or prototype objects.
 */
export function maskPayload(
  payload: Record<string, unknown>,
  paths: string[],
): Record<string, unknown> {
  const copy = structuredClone(payload);
  for (const path of paths) {
    const keys = path.split('.');
    let node: unknown = copy;
    for (const key of keys.slice(0, -1)) {
      node =
        node !== null && typeof node === 'object' && Object.hasOwn(node, key)
          ? (node as Record<string, unknown>)[key]
          : undefined;
    }
    const last = keys[keys.length - 1]!;
    if (node !== null && typeof node === 'object' && Object.hasOwn(node, last)) {
      (node as Record<string, unknown>)[last] = MASK;
    }
  }
  return copy;
}

/** Port for HUB-S03; WEB-008 provides the HTTP adapter from CORE-017. */
export abstract class RunMonitorApi {
  /** False when the service has no cancel; the Cancel run action is then not shown. */
  readonly canCancel: boolean = true;
  abstract runs(filter?: { status?: RunStatus }): Promise<RunSummary[]>;
  abstract run(id: string): Promise<RunDetail>;
  /** BR-HUB-03: same run, same trigger event id; only failed runs. */
  abstract retry(id: string): Promise<RunDetail>;
  /** Only running runs. */
  abstract cancel(id: string): Promise<RunDetail>;
}

function seed(
  id: string,
  workflow: string,
  subject: string | null,
  status: RunStatus,
  startedAt: string,
  steps: [string, RunStatus, string | null][],
): RunDetail {
  const ended = status === 'COMPLETED' || status === 'CANCELLED';
  const current = steps.find(([, s]) => s !== 'COMPLETED');
  return {
    id,
    workflow,
    version: 1,
    status,
    startedAt,
    triggerEventId: `evt-${id}`,
    attempt: 1,
    subject,
    currentStep: ended ? null : (current?.[0] ?? null),
    steps: steps.map(([name, s, error]) => ({ name, status: s, at: startedAt, error })),
    payload: { orderId: `ORD-${id}`, patient: { name: 'Synthetic Patient', uhid: 'UH-0000' } },
    patientFields: ['patient.name', 'patient.uhid'],
  };
}

const summary = (run: RunDetail): RunSummary => ({
  id: run.id,
  workflow: run.workflow,
  version: run.version,
  status: run.status,
  startedAt: run.startedAt,
  triggerEventId: run.triggerEventId,
  attempt: run.attempt,
  subject: run.subject,
  currentStep: run.currentStep,
});

/** ISO time of today (or days before) at a local clock time, so the demo always shows fresh runs. */
function at(time: string, daysAgo = 0): string {
  const [h, m] = time.split(':').map(Number);
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h!, m!, 0, 0);
  return d.toISOString();
}

/** Synthetic runs only, kept per adapter instance. */
@Injectable()
export class InMemoryRunMonitorApi extends RunMonitorApi {
  private readonly store: RunDetail[] = [
    seed(
      'run-5',
      'Bill discount approval',
      'Bill 2041, Synthetic Patient A',
      'WAITING',
      at('10:12'),
      [
        ['Request discount', 'COMPLETED', null],
        ['Billing officer approves', 'WAITING', null],
      ],
    ),
    seed('run-4', 'Patient registration approval', 'Synthetic Patient B', 'FAILED', at('10:05'), [
      ['Receive registration', 'COMPLETED', null],
      ['Check duplicates', 'FAILED', 'Duplicate check did not answer'],
    ]),
    seed('run-3', 'Admission to bed allocation', 'Synthetic Patient C', 'RUNNING', at('09:58'), [
      ['Admission request', 'COMPLETED', null],
      ['Assign bed', 'RUNNING', null],
    ]),
    seed('run-2', 'Discharge summary export', null, 'FAILED', at('09:31'), [
      ['Build document', 'COMPLETED', null],
      ['Send to archive', 'FAILED', 'Archive endpoint did not answer'],
    ]),
    seed('run-1', 'Invoice reminder', null, 'COMPLETED', at('09:12', 1), [
      ['Select invoices', 'COMPLETED', null],
      ['Send reminder', 'COMPLETED', null],
    ]),
  ];

  async runs(filter: { status?: RunStatus } = {}) {
    return this.store
      .filter((r) => !filter.status || r.status === filter.status)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((r) => structuredClone(summary(r)));
  }

  async run(id: string) {
    return structuredClone(this.find(id));
  }

  async retry(id: string) {
    const run = this.find(id);
    if (run.status !== 'FAILED') throw new RunMonitorError('not-allowed');
    run.status = 'RUNNING';
    run.attempt += 1;
    run.currentStep = run.steps.find((st) => st.status !== 'COMPLETED')?.name ?? null;
    return structuredClone(run);
  }

  async cancel(id: string) {
    const run = this.find(id);
    if (run.status !== 'RUNNING') throw new RunMonitorError('not-allowed');
    run.status = 'CANCELLED';
    run.currentStep = null;
    return structuredClone(run);
  }

  private find(id: string) {
    const run = this.store.find((r) => r.id === id);
    if (!run) throw new RunMonitorError('not-found');
    return run;
  }
}
