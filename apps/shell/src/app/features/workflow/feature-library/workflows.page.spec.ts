import { Injector, runInInjectionContext } from '@angular/core';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { InMemoryWorkflowApi, WorkflowApi } from '@arkaa/core';
import { WorkflowLibrary } from './workflow-library.page';
import { WorkflowEditor } from './workflows.page';

const flush = () => new Promise((done) => setTimeout(done));
const query = (filters: Record<string, string> = {}, text = '') => ({
  searchType: 'name',
  text,
  filters,
  cursor: null,
});

function injector(api: WorkflowApi, id = '') {
  const router = { navigate: vi.fn(async () => true) };
  const route = { snapshot: { paramMap: convertToParamMap({ id }) } };
  return {
    router,
    injector: Injector.create({
      providers: [
        { provide: WorkflowApi, useValue: api },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route },
      ],
    }),
  };
}

describe('WorkflowLibrary (HUB-S01, DOC-007 08)', () => {
  it('searches by name and filters by status chip, showing words not codes', async () => {
    const { injector: i } = injector(new InMemoryWorkflowApi());
    const library = runInInjectionContext(i, () => new WorkflowLibrary());
    const rows = async (text = '') => (await library['source'](query({}, text))).rows;
    const all = await rows();
    expect(all.map((w) => w.name)).toHaveLength(3);
    expect(all.find((w) => w.name === 'Discount approval')).toMatchObject({
      area: 'Billing',
      status: 'Active',
      steps: 3,
    });
    expect(library['chips']().map((c) => `${c.label} ${c.count}`)).toEqual([
      'All 3',
      'Active 1',
      'Tested 1',
      'Draft 1',
    ]);
    library['status'].set('TESTED');
    expect((await rows()).map((w) => w.name)).toEqual(['Refund approval']);
    library['status'].set('');
    expect((await rows('po')).map((w) => w.name)).toEqual(['High-value PO approval']);
  });

  it('starts a new workflow from a template and opens the draft', async () => {
    const api = new InMemoryWorkflowApi();
    const { injector: i, router } = injector(api);
    const library = runInInjectionContext(i, () => new WorkflowLibrary());
    await library['openTemplates']();
    expect(library['choosing']()).toBe(true);
    await library['clone'](library['templates']()[1]);
    expect(library['choosing']()).toBe(false);
    const [created] = await api.list({ module: 'IPD' });
    expect(created.status).toBe('DRAFT');
    expect(router.navigate).toHaveBeenCalledWith(['/admin/workflows', created.id]);
  });
});

describe('WorkflowEditor (HUB-S02)', () => {
  it('keeps a published version read-only and saves edits as a new draft', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = runInInjectionContext(
      injector(api, 'wf-discount').injector,
      () => new WorkflowEditor(),
    );
    await flush();
    expect(editor['title']()).toBe('Discount approval');
    expect(editor['readOnly']()).toBe(true);
    editor['text'].set(editor['text']().replace('type: approval', 'type: approve'));
    await editor['validate']();
    expect(editor['issues']()).toEqual([{ line: 10, message: 'Unknown step type "approve"' }]);
    editor['text'].set(editor['text']().replace('type: approve', 'type: approval'));
    await editor['validate']();
    expect(editor['message']()).toBe('No problems found.');
    await editor['save']();
    expect(editor['message']()).toBe('Saved as DRAFT version 3.');
    expect(editor['readOnly']()).toBe(false);
    expect(editor['canTest']()).toBe(true);
    await editor['test']();
    expect(editor['message']()).toBe('Test passed: TESTED.');
    expect(editor['canPublish']()).toBe(true);
    await editor['publish']();
    expect(editor['current']()?.status).toBe('PUBLISHED');
  });

  it('refuses to publish a draft and publishes a tested version (BR-HUB-02)', async () => {
    const api = new InMemoryWorkflowApi();
    const draft = runInInjectionContext(
      injector(api, 'wf-purchase').injector,
      () => new WorkflowEditor(),
    );
    await flush();
    expect(draft['canPublish']()).toBe(false);
    await draft['publish']();
    expect(draft['message']()).toBe(
      'Only a TESTED version can be published. Validate and test it first.',
    );
    const tested = runInInjectionContext(
      injector(api, 'wf-refund').injector,
      () => new WorkflowEditor(),
    );
    await flush();
    expect(tested['canPublish']()).toBe(true);
    tested['text'].set(tested['text']() + '\n# unsaved');
    expect(tested['canPublish']()).toBe(false);
    tested['text'].set(tested['current']()!.text);
    await tested['publish']();
    expect(tested['message']()).toBe('Published.');
    expect(tested['current']()?.status).toBe('PUBLISHED');
  });

  it('keeps a failing version in DRAFT', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = runInInjectionContext(
      injector(api, 'wf-purchase').injector,
      () => new WorkflowEditor(),
    );
    await flush();
    editor['text'].set('name: x');
    expect(editor['canTest']()).toBe(false);
    await editor['save']();
    await editor['test']();
    expect(editor['message']()).toBe('Test failed; the version stays DRAFT.');
    expect(editor['issues']().length).toBeGreaterThan(0);
    expect(editor['current']()?.status).toBe('DRAFT');
  });

  it('reports an unknown workflow', async () => {
    const editor = runInInjectionContext(
      injector(new InMemoryWorkflowApi(), 'missing').injector,
      () => new WorkflowEditor(),
    );
    await flush();
    expect(editor['message']()).toBe('Workflow not found.');
  });
});
