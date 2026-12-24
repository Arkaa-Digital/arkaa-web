import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { HttpPipelineApi, PipelineError, parsePipelineIssues } from './pipelines-http';

const BASE = '/api/';

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpPipelineApi(send, BASE) };
}

const DEFINITION = {
  schemaVersion: 1,
  code: 'lab-results-import',
  steps: [
    { kind: 'source', connector: 'lab-feed' },
    { kind: 'filter', expression: 'row.value > 0' },
  ],
};

describe('HttpPipelineApi', () => {
  it('lists the tenant pipelines page by page without definitions', async () => {
    const { api, calls } = fake([
      {
        status: 200,
        body: {
          items: [
            {
              code: 'lab-results-import',
              latestVersion: 3,
              publishedVersion: 2,
              updatedAt: '2026-12-24T08:00:00Z',
            },
          ],
          nextCursor: 'bGFi',
        },
      },
      {
        status: 200,
        body: {
          items: [{ code: 'stock-export', latestVersion: 1, updatedAt: '2026-12-23T08:00:00Z' }],
        },
      },
    ]);
    const pipelines = await api.list();
    expect(pipelines).toEqual([
      {
        code: 'lab-results-import',
        latestVersion: 3,
        publishedVersion: 2,
        updatedAt: '2026-12-24T08:00:00Z',
      },
      {
        code: 'stock-export',
        latestVersion: 1,
        publishedVersion: null,
        updatedAt: '2026-12-23T08:00:00Z',
      },
    ]);
    expect(calls.map((c) => c.url)).toEqual([
      '/api/workflow/v1/pipelines?limit=100',
      '/api/workflow/v1/pipelines?limit=100&cursor=bGFi',
    ]);
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  it('stops after five pages and maps a refusal to forbidden', async () => {
    const page = { status: 200, body: { items: [], nextCursor: 'more' } };
    const paged = fake([page, page, page, page, page, page]);
    await paged.api.list();
    expect(paged.calls).toHaveLength(5);
    const refused = fake([{ status: 403, body: null }]);
    await expect(refused.api.list()).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('uploads the definition text and returns the new version', async () => {
    const { api, calls } = fake([
      { status: 201, body: { code: 'lab-results-import', version: 2 } },
    ]);
    const saved = await api.upload(JSON.stringify(DEFINITION));
    expect(saved).toEqual({ code: 'lab-results-import', version: 2 });
    expect(calls[0]).toEqual({
      method: 'POST',
      url: '/api/workflow/v1/pipelines',
      body: DEFINITION,
    });
  });

  it('reports text that is not JSON as an issue without a call', async () => {
    const { api, calls } = fake([]);
    await expect(api.upload('{ steps: ')).rejects.toMatchObject({
      code: 'invalid',
      issues: [{ path: '', message: 'The definition is not valid JSON' }],
    });
    expect(calls).toHaveLength(0);
  });

  it('maps a 422 answer to the listed definition issues', async () => {
    const { api } = fake([
      {
        status: 422,
        body: {
          code: 'HUB-PIPELINE-INVALID',
          errors: ['/steps/1/expression: an expression of up to 1024 characters is required'],
        },
      },
    ]);
    const failure = await api.upload(JSON.stringify(DEFINITION)).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(PipelineError);
    expect((failure as PipelineError).issues).toEqual([
      {
        path: '/steps/1/expression',
        message: 'an expression of up to 1024 characters is required',
      },
    ]);
  });

  it('reads one version with the code and version in the path', async () => {
    const { api, calls } = fake([{ status: 200, body: DEFINITION }]);
    const version = await api.get('lab-results-import', 2);
    expect(calls[0]).toEqual({
      method: 'GET',
      url: '/api/workflow/v1/pipelines/lab-results-import/versions/2',
    });
    expect(version).toEqual({
      code: 'lab-results-import',
      version: 2,
      text: JSON.stringify(DEFINITION, null, 2),
    });
  });

  it('answers not-found for an unknown version', async () => {
    const { api } = fake([{ status: 404, body: null }]);
    await expect(api.get('missing', 1)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('dry-runs with sample rows and references and returns the output rows', async () => {
    const rows = [{ value: 3 }, { value: 0 }];
    const { api, calls } = fake([{ status: 200, body: [{ value: 3 }] }]);
    const output = await api.dryRun('lab-results-import', 2, rows, { units: [{ code: 'mg' }] });
    expect(output).toEqual([{ value: 3 }]);
    expect(calls[0]).toEqual({
      method: 'POST',
      url: '/api/workflow/v1/pipelines/lab-results-import/versions/2:dry-run',
      body: { rows, references: { units: [{ code: 'mg' }] } },
    });
  });

  it('publishes with the sample rows the server re-checks', async () => {
    const rows = [{ value: 3 }];
    const { api, calls } = fake([{ status: 204, body: null }]);
    await api.publish('lab-results-import', 2, rows);
    expect(calls[0]).toEqual({
      method: 'POST',
      url: '/api/workflow/v1/pipelines/lab-results-import/versions/2:publish',
      body: { rows, references: {} },
    });
  });

  it('refuses to publish without sample rows before calling the server', async () => {
    const { api, calls } = fake([]);
    await expect(api.publish('lab-results-import', 2, [])).rejects.toMatchObject({
      code: 'invalid',
      issues: [{ path: '/rows', message: 'publication requires sample rows' }],
    });
    expect(calls).toHaveLength(0);
  });

  it('maps 403 and 409 to their own errors', async () => {
    const { api } = fake([
      { status: 403, body: null },
      { status: 409, body: { code: 'HUB-UPLOAD-KEY-REUSED' } },
    ]);
    await expect(api.get('a', 1)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.upload(JSON.stringify(DEFINITION))).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('throws a plain error for other answers', async () => {
    const { api } = fake([{ status: 500, body: null }]);
    await expect(api.get('a', 1)).rejects.toThrow('Workflow service answered 500');
  });

  it('encodes the code in the path', async () => {
    const { api, calls } = fake([{ status: 200, body: DEFINITION }]);
    await api.get('a/b', 1);
    expect(calls[0]?.url).toBe('/api/workflow/v1/pipelines/a%2Fb/versions/1');
  });
});

describe('parsePipelineIssues', () => {
  it('splits the location from the message and keeps lines without one', () => {
    expect(parsePipelineIssues(['/code: does not match', 'sample evaluation failed', 7])).toEqual([
      { path: '/code', message: 'does not match' },
      { path: '', message: 'sample evaluation failed' },
    ]);
  });

  it('answers no issues for a body without a list', () => {
    expect(parsePipelineIssues(undefined)).toEqual([]);
  });
});

describe('parsePipelineIssues after the error interceptor', () => {
  it('reads field and message entries', () => {
    expect(parsePipelineIssues([{ field: '/code', message: 'bad' }, { field: 1 }])).toEqual([
      { path: '/code', message: 'bad' },
    ]);
  });
});
