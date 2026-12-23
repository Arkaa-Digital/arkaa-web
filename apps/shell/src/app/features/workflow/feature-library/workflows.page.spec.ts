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

describe('WorkflowEditor (HUB-S02, DOC-007 08b/08c)', () => {
  const open = async (api: WorkflowApi, id: string) => {
    const editor = runInInjectionContext(injector(api, id).injector, () => new WorkflowEditor());
    await flush();
    return editor;
  };

  it('checks the text as it is typed and never changes the live version on edit', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = await open(api, 'wf-discount');
    expect(editor['title']()).toBe('Discount approval');
    expect(editor['intro']()).toBe(
      'Version 2 is live. Your changes become a draft of version 3; nothing changes until you publish.',
    );
    expect(editor['problemText']()).toBe('No problems found');
    editor['edit'](editor['text']().replace('type: approval', 'type: approve'));
    expect(editor['problems']()).toEqual([{ line: 10, message: 'Unknown step type "approve"' }]);
    expect(editor['problemText']()).toBe('1 problem');
    expect(editor['canPublish']()).toBe(false);
    expect((await api.getVersion('wf-discount')).status).toBe('PUBLISHED');
    editor['discard']();
    expect(editor['dirty']()).toBe(false);
  });

  it('tests without storing or notifying anything, then publishes after confirmation', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = await open(api, 'wf-discount');
    expect(editor['publishLabel']()).toBe('Publish version 3');
    expect(editor['canPublish']()).toBe(false);
    editor['edit'](editor['text']() + '\n# reviewed');
    await editor['test']();
    expect(editor['result']()).toEqual({ passed: true, issues: [] });
    expect(editor['message']()).toBe('Test passed. Nothing was saved.');
    expect((await api.getVersion('wf-discount')).version).toBe(2);
    expect(editor['versionRows']()).toHaveLength(2);
    expect(editor['canPublish']()).toBe(true);
    editor['edit'](editor['text']() + '\n# changed again');
    expect(editor['canPublish']()).toBe(false);
    await editor['test']();
    expect(editor['confirmText']()).toContain('instead of version 2');
    await editor['publish']();
    expect(editor['message']()).toBe('Version 3 is live.');
    expect(editor['current']()).toMatchObject({ version: 3, status: 'PUBLISHED' });
    expect((await api.getVersion('wf-discount', 2)).status).toBe('RETIRED');
  });

  it('publishes a tested version only while the text is saved (BR-HUB-02)', async () => {
    const api = new InMemoryWorkflowApi();
    const draft = await open(api, 'wf-purchase');
    expect(draft['canPublish']()).toBe(false);
    await draft['publish']();
    expect(draft['message']()).toBe('Test with sample data before you publish.');
    expect((await api.getVersion('wf-purchase')).status).toBe('DRAFT');
    const tested = await open(api, 'wf-refund');
    expect(tested['canPublish']()).toBe(true);
    tested['edit'](tested['text']() + '\n# unsaved');
    expect(tested['canPublish']()).toBe(false);
    tested['discard']();
    await tested['publish']();
    expect(tested['current']()?.status).toBe('PUBLISHED');
  });

  it('keeps a failing test unpublished, stores nothing and lists the problems by line', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = await open(api, 'wf-purchase');
    editor['edit']('name: x');
    await editor['test']();
    expect(editor['result']()?.passed).toBe(false);
    expect(editor['result']()?.issues.length).toBeGreaterThan(0);
    expect(editor['message']()).toBe('The test found problems. Nothing was saved.');
    expect((await api.getVersion('wf-purchase')).version).toBe(1);
    expect(editor['canPublish']()).toBe(false);
  });

  it('tests a saved draft in place without a new version', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = await open(api, 'wf-purchase');
    await editor['test']();
    expect(editor['current']()).toMatchObject({ version: 1, status: 'TESTED' });
    expect(editor['canPublish']()).toBe(true);
  });

  it('saves a draft and lists every version in words', async () => {
    const api = new InMemoryWorkflowApi();
    const editor = await open(api, 'wf-discount');
    editor['edit'](editor['text']() + '\n# note');
    await editor['save']();
    expect(editor['message']()).toBe('Draft of version 3 saved.');
    expect(editor['versionRows']().map((v) => `${v.version} ${v.text}`)).toEqual([
      '3 Draft',
      '2 Live',
      '1 Retired',
    ]);
  });

  it('reports an unknown workflow', async () => {
    const editor = await open(new InMemoryWorkflowApi(), 'missing');
    expect(editor['message']()).toBe('Workflow not found.');
  });
});
