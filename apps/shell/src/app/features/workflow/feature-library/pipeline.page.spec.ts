import { Injector, runInInjectionContext } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { HttpPipelineApi, type HttpCall, type HttpReply } from '@arkaa/core';
import { PipelineEditor } from './pipeline.page';

const DEFINITION = { schemaVersion: 1, code: 'lab-import', steps: [{ kind: 'source' }] };

function editor(replies: HttpReply[], live = true, query: Record<string, string> = {}) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall) => {
    calls.push(call);
    return replies.shift() ?? { status: 500, body: null };
  };
  const api = live ? new HttpPipelineApi(send, '/api/') : null;
  const injector = Injector.create({
    providers: [
      { provide: HttpPipelineApi, useValue: api },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
      },
    ],
  });
  return { calls, page: runInInjectionContext(injector, () => new PipelineEditor()) };
}

describe('PipelineEditor (HUB-S02 pipelines)', () => {
  it('explains that pipelines need the live workflow service when it is off', () => {
    const { page } = editor([], false);
    expect(page['live']).toBe(false);
  });

  it('opens the version chosen in the library', async () => {
    const { page, calls } = editor([{ status: 200, body: DEFINITION }], true, {
      code: 'lab-import',
      version: '3',
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(calls[0]?.url).toBe('/api/workflow/v1/pipelines/lab-import/versions/3');
    expect(page['version']()).toBe(3);
    await vi.waitFor(() => expect(JSON.parse(page['text']() || 'null')).toEqual(DEFINITION));
  });

  it('ignores a library link without a usable version', () => {
    const { calls, page } = editor([], true, { code: 'lab-import', version: 'x' });
    expect(calls).toHaveLength(0);
    expect(page['code']()).toBe('');
  });

  it('opens a version and uploads the edited text as a new version', async () => {
    const { page, calls } = editor([
      { status: 200, body: DEFINITION },
      { status: 201, body: { code: 'lab-import', version: 2 } },
    ]);
    page['code'].set('lab-import');
    page['version'].set(1);
    await page['open']();
    expect(JSON.parse(page['text']())).toEqual(DEFINITION);
    await page['upload']();
    expect(page['version']()).toBe(2);
    expect(page['message']()).toBe('Saved as version 2.');
    expect(calls[1]?.method).toBe('POST');
  });

  it('shows the server issues by location', async () => {
    const { page } = editor([
      {
        status: 422,
        body: { errors: ['/steps/0/connector: an allowed tenant connector is required'] },
      },
    ]);
    page['text'].set(JSON.stringify(DEFINITION));
    await page['upload']();
    expect(page['issues']()).toEqual([
      { path: '/steps/0/connector', message: 'an allowed tenant connector is required' },
    ]);
  });

  it('dry-runs the sample rows and lists the output rows', async () => {
    const { page, calls } = editor([{ status: 200, body: [{ value: 3 }] }]);
    page['code'].set('lab-import');
    page['version'].set(2);
    page['samples'].set('[{"value":3},{"value":0}]');
    await page['dryRun']();
    expect(page['output']()).toBe(JSON.stringify([{ value: 3 }], null, 2));
    expect(page['message']()).toBe('The test returned 1 row; nothing was written.');
    expect(calls[0]?.body).toEqual({ rows: [{ value: 3 }, { value: 0 }], references: {} });
  });

  it('rejects sample rows that are not a JSON list without a call', async () => {
    const { page, calls } = editor([]);
    page['code'].set('lab-import');
    page['version'].set(2);
    page['samples'].set('{"value":3}');
    await page['dryRun']();
    expect(page['issues']()).toEqual([
      { path: '/rows', message: 'Sample rows must be a JSON list' },
    ]);
    expect(calls).toHaveLength(0);
  });

  it('publishes the opened version with its sample rows', async () => {
    const { page, calls } = editor([{ status: 204, body: null }]);
    page['code'].set('lab-import');
    page['version'].set(2);
    page['samples'].set('[{"value":3}]');
    await page['publish']();
    expect(page['message']()).toBe('Version 2 published.');
    expect(calls[0]?.url).toBe('/api/workflow/v1/pipelines/lab-import/versions/2:publish');
  });

  it('shows the error message for a missing version', async () => {
    const { page } = editor([{ status: 404, body: null }]);
    page['code'].set('nope');
    page['version'].set(1);
    await page['open']();
    expect(page['message']()).toBe('Pipeline version not found.');
  });
});
