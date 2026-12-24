import type { HttpCall, HttpSend } from './organisation-http';
import {
  RunMonitorApi,
  RunMonitorError,
  type RunDetail,
  type RunStatus,
  type RunStep,
  type RunSummary,
} from './run-monitor';

/**
 * HUB-S03 on the CORE-028 pipeline runs of the workflow service: the caller's own runs in the
 * current tenant and facility, one run with its steps, and retry of a failed run. The service
 * keeps no payload in a run, so nothing patient-related is shown; cancel is not offered by the
 * service and is refused.
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

const STATUSES: Record<string, RunStatus> = {
  PENDING: 'RUNNING',
  RUNNING: 'RUNNING',
  FAILED: 'FAILED',
  COMPLETED: 'COMPLETED',
};

const FAILURES: Record<string, string> = {
  'step-failed': 'The step failed.',
  'definition-invalid': 'The pipeline definition is not valid.',
};

/** A pipeline code such as `lab-results-import` in words: "Lab results import". */
export function pipelineName(code: string): string {
  const words = code
    .replace(/[-_.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Pipeline';
}

const stepName = (ordinal: number) => `Step ${ordinal + 1}`;

type Body = Record<string, unknown>;

function summary(run: Body): RunSummary {
  const status = STATUSES[String(run['status'])] ?? 'FAILED';
  const next = run['nextStep'];
  return {
    id: String(run['id'] ?? ''),
    workflow: pipelineName(String(run['pipelineCode'] ?? '')),
    version: Number(run['pipelineVersion'] ?? 0),
    status,
    startedAt: String(run['createdAt'] ?? ''),
    triggerEventId: '',
    attempt: 1,
    subject: null,
    currentStep: status !== 'COMPLETED' && typeof next === 'number' ? stepName(next) : null,
  };
}

function detail(run: Body): RunDetail {
  const at = String(run['updatedAt'] ?? run['createdAt'] ?? '');
  const steps = Array.isArray(run['steps']) ? (run['steps'] as Body[]) : [];
  return {
    ...summary(run),
    steps: steps.map((step): RunStep => ({
      name: stepName(Number(step['ordinal'] ?? 0)),
      status: step['status'] === 'COMPLETED' ? 'COMPLETED' : 'FAILED',
      at,
      error:
        step['status'] === 'COMPLETED'
          ? null
          : (FAILURES[String(step['failureCode'])] ?? 'The step failed.'),
    })),
    payload: {},
    patientFields: [],
  };
}

export class HttpRunMonitorApi extends RunMonitorApi {
  override readonly canCancel = false;

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(path = ''): string {
    return `${this.apiBaseUrl}workflow/v1/pipeline-runs${path}`;
  }

  private async call(call: HttpCall): Promise<Body> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return (reply.body ?? {}) as Body;
    if (reply.status === 404) throw new RunMonitorError('not-found');
    if (reply.status === 403 || reply.status === 409) throw new RunMonitorError('not-allowed');
    throw new Error(`Workflow service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  async runs(filter?: { status?: RunStatus }): Promise<RunSummary[]> {
    if (filter?.status === 'WAITING' || filter?.status === 'CANCELLED') return [];
    const runs: RunSummary[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const query: string =
        `?limit=${PAGE_SIZE}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
      const body = await this.call({ method: 'GET', url: this.url(query) });
      const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
      runs.push(...items.map(summary));
      cursor = typeof body['nextCursor'] === 'string' ? body['nextCursor'] : null;
      if (!cursor) break;
    }
    return filter?.status ? runs.filter((run) => run.status === filter.status) : runs;
  }

  async run(id: string): Promise<RunDetail> {
    return detail(await this.call({ method: 'GET', url: this.url(`/${encodeURIComponent(id)}`) }));
  }

  /** BR-HUB-03: the service resumes the failed run from its failed step. */
  async retry(id: string): Promise<RunDetail> {
    await this.call({ method: 'POST', url: this.url(`/${encodeURIComponent(id)}:retry`) });
    return this.run(id);
  }

  /** The service has no cancel; refused without a call. */
  async cancel(): Promise<RunDetail> {
    throw new RunMonitorError('not-allowed');
  }
}
