import { Injector, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import {
  HttpPipelineApi,
  InMemoryWorkflowApi,
  WorkflowApi,
  type HttpCall,
  type HttpReply,
} from '@arkaa/core';
import { WorkflowLibrary } from './workflow-library.page';

const PIPELINES = {
  items: [
    {
      code: 'lab-results-import',
      latestVersion: 3,
      publishedVersion: 2,
      updatedAt: '2026-12-24T08:00:00Z',
    },
    { code: 'stock-export', latestVersion: 1, updatedAt: '2026-12-23T08:00:00Z' },
  ],
};

function library(live: boolean) {
  const calls: HttpCall[] = [];
  const routes: unknown[][] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    return { status: 200, body: PIPELINES };
  };
  const router = { navigate: async (...args: unknown[]) => routes.push(args) };
  const injector = Injector.create({
    providers: [
      { provide: WorkflowApi, useValue: new InMemoryWorkflowApi() },
      { provide: HttpPipelineApi, useValue: live ? new HttpPipelineApi(send, '/api/') : null },
      { provide: Router, useValue: router },
    ],
  });
  return { calls, routes, page: runInInjectionContext(injector, () => new WorkflowLibrary()) };
}

const query = { text: '', filters: {}, cursor: null } as never;

describe('WorkflowLibrary (HUB-S01)', () => {
  it('lists only the live pipelines when the workflow service is on', async () => {
    const { page, calls } = library(true);
    const { rows } = await page['source'](query);
    expect(rows.map((r) => [r.name, r.area, r.status, r.lastRun])).toEqual([
      ['Lab results import', 'Data pipelines', 'Active', ''],
      ['Stock export', 'Data pipelines', 'Draft', ''],
    ]);
    expect(calls).toHaveLength(1);
    expect(page['chips']().map((c) => [c.label, c.count])).toEqual([
      ['All', 2],
      ['Active', 1],
      ['Draft', 1],
    ]);
  });

  it('opens a live pipeline at its latest version and starts new ones in the pipeline editor', async () => {
    const { page, routes } = library(true);
    await page['source'](query);
    await page['edit']('pipeline:lab-results-import');
    await page['openTemplates']();
    expect(routes).toEqual([
      [['/admin/workflows/pipelines'], { queryParams: { code: 'lab-results-import', version: 3 } }],
      [['/admin/workflows/pipelines']],
    ]);
    expect(page['choosing']()).toBe(false);
  });

  it('keeps the synthetic processes and templates without the live service', async () => {
    const { page, calls, routes } = library(false);
    const { rows } = await page['source'](query);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.area !== 'Data pipelines')).toBe(true);
    await page['openTemplates']();
    expect(page['choosing']()).toBe(true);
    expect(calls).toHaveLength(0);
    expect(routes).toHaveLength(0);
  });
});
