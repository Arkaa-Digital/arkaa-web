import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { RunMonitorError } from './run-monitor';
import { HttpRunMonitorApi, pipelineName } from './run-monitor-http';

const BASE = '/api/';
const RUN = {
  id: '0b6c3f0e-1d2a-4c55-9a51-2f1f0c1d9e01',
  pipelineCode: 'lab-results-import',
  pipelineVersion: 3,
  status: 'FAILED',
  nextStep: 1,
  createdAt: '2026-12-24T03:00:00Z',
  updatedAt: '2026-12-24T03:01:00Z',
};

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpRunMonitorApi(send, BASE) };
}

describe('HttpRunMonitorApi', () => {
  it('lists runs newest first with the pipeline name in words and follows the next page', async () => {
    const { api, calls } = fake([
      { status: 200, body: { items: [RUN], nextCursor: 'page-2' } },
      { status: 200, body: { items: [{ ...RUN, id: 'r2', status: 'PENDING', nextStep: 0 }] } },
    ]);
    const runs = await api.runs();
    expect(calls.map((c) => c.url)).toEqual([
      '/api/workflow/v1/pipeline-runs?limit=100',
      '/api/workflow/v1/pipeline-runs?limit=100&cursor=page-2',
    ]);
    expect(runs[0]).toEqual({
      id: RUN.id,
      workflow: 'Lab results import',
      version: 3,
      status: 'FAILED',
      startedAt: RUN.createdAt,
      triggerEventId: '',
      attempt: 1,
      subject: null,
      currentStep: 'Step 2',
    });
    expect(runs[1]).toMatchObject({ status: 'RUNNING', currentStep: 'Step 1' });
  });

  it('filters by status on the client, and the statuses the service has no runs for are empty', async () => {
    const { api, calls } = fake([
      { status: 200, body: { items: [RUN, { ...RUN, id: 'r2', status: 'COMPLETED' }] } },
    ]);
    expect((await api.runs({ status: 'FAILED' })).map((r) => r.id)).toEqual([RUN.id]);
    expect(await api.runs({ status: 'WAITING' })).toEqual([]);
    expect(await api.runs({ status: 'CANCELLED' })).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it('stops after a bounded number of pages', async () => {
    const page = { status: 200, body: { items: [RUN], nextCursor: 'more' } };
    const { api, calls } = fake(Array.from({ length: 10 }, () => ({ ...page })));
    await api.runs();
    expect(calls).toHaveLength(5);
  });

  it('reads one run with its steps in words and no payload', async () => {
    const { api, calls } = fake([
      {
        status: 200,
        body: {
          ...RUN,
          steps: [
            { ordinal: 0, status: 'COMPLETED' },
            { ordinal: 1, status: 'FAILED', failureCode: 'step-failed' },
          ],
        },
      },
    ]);
    const run = await api.run(RUN.id);
    expect(calls[0]).toEqual({
      method: 'GET',
      url: `/api/workflow/v1/pipeline-runs/${RUN.id}`,
    });
    expect(run.steps).toEqual([
      { name: 'Step 1', status: 'COMPLETED', at: RUN.updatedAt, error: null },
      { name: 'Step 2', status: 'FAILED', at: RUN.updatedAt, error: 'The step failed.' },
    ]);
    expect(run.payload).toEqual({});
    expect(run.patientFields).toEqual([]);
  });

  it('retries a failed run and reads it again', async () => {
    const { api, calls } = fake([
      { status: 202, body: { ...RUN, status: 'PENDING' } },
      { status: 200, body: { ...RUN, status: 'PENDING', steps: [] } },
    ]);
    const run = await api.retry(RUN.id);
    expect(calls[0]).toEqual({
      method: 'POST',
      url: `/api/workflow/v1/pipeline-runs/${RUN.id}:retry`,
    });
    expect(run.status).toBe('RUNNING');
  });

  it('maps refusals to the monitor errors and never cancels', async () => {
    const { api } = fake([{ status: 404 }, { status: 403 }, { status: 409 }, { status: 500 }]);
    await expect(api.run('x')).rejects.toEqual(new RunMonitorError('not-found'));
    await expect(api.run('x')).rejects.toEqual(new RunMonitorError('not-allowed'));
    await expect(api.retry('x')).rejects.toEqual(new RunMonitorError('not-allowed'));
    await expect(api.run('x')).rejects.toThrow('Workflow service answered 500');
    await expect(api.cancel('x')).rejects.toEqual(new RunMonitorError('not-allowed'));
    expect(api.canCancel).toBe(false);
  });

  it('encodes the run id in the address', async () => {
    const { api, calls } = fake([{ status: 404 }]);
    await expect(api.run('a/b')).rejects.toBeInstanceOf(RunMonitorError);
    expect(calls[0]!.url).toBe('/api/workflow/v1/pipeline-runs/a%2Fb');
  });

  it('writes a pipeline code in words', () => {
    expect(pipelineName('lab-results-import')).toBe('Lab results import');
    expect(pipelineName('opd_daily.summary')).toBe('Opd daily summary');
    expect(pipelineName('')).toBe('Pipeline');
  });
});
