import { describe, expect, it } from 'vitest';
import { InMemoryWorkflowApi, validateWorkflow, WorkflowError } from './workflows';

const VALID = `name: Discount approval
trigger: bill.discount.requested.v1
steps:
  - id: check
    type: condition
    when: discountPercent <= 10
    then: done
    else: manager
  - id: manager
    type: approval
    role: BILLING_MANAGER
    next: done
  - id: done
    type: end`;

describe('validateWorkflow', () => {
  it('accepts a complete definition', () => {
    expect(validateWorkflow(VALID)).toEqual([]);
  });

  it('reports missing fields and an empty step list', () => {
    expect(validateWorkflow('name: x')).toEqual([
      { line: 1, message: 'trigger is required' },
      { line: 1, message: 'steps are required' },
    ]);
  });

  it('reports errors with their line numbers', () => {
    const text = VALID.replace('type: approval', 'type: approve')
      .replace('next: done', 'next: nowhere')
      .replace('discountPercent <= 10', '(discountPercent <= 10');
    expect(validateWorkflow(text)).toEqual([
      { line: 6, message: 'Unbalanced brackets in the condition' },
      { line: 10, message: 'Unknown step type "approve"' },
      { line: 12, message: 'Step "nowhere" does not exist' },
    ]);
  });

  it('rejects duplicate step ids, unknown keys, unparseable lines and a flow without an end', () => {
    const text = `name: x
trigger: t.v1
colour: red
steps:
  - id: a
    type: notification
    next: a
  - id: a
    type: timer
this is not a field`;
    expect(validateWorkflow(text)).toEqual([
      { line: 3, message: 'Unknown field "colour"' },
      { line: 8, message: 'Step id "a" is used twice' },
      { line: 10, message: 'Expected "field: value"' },
      { line: 4, message: 'The workflow needs an end step' },
    ]);
  });
});

describe('InMemoryWorkflowApi', () => {
  it('takes a user-created workflow from DRAFT through TESTED to PUBLISHED', async () => {
    const api = new InMemoryWorkflowApi();
    const [template] = await api.templates();
    const copy = await api.cloneTemplate(template.code);
    const draft = await api.saveDraft(copy.id, VALID);
    expect(draft.status).toBe('DRAFT');
    const tested = await api.test(copy.id, draft.version);
    expect(tested).toMatchObject({ issues: [], version: { status: 'TESTED' } });
    const published = await api.publish(copy.id, draft.version);
    expect(published.status).toBe('PUBLISHED');
    expect((await api.list()).find((w) => w.id === copy.id)).toMatchObject({
      status: 'PUBLISHED',
      version: draft.version,
    });
  });

  it('keeps a user-created draft with issues in DRAFT and refuses to publish it', async () => {
    const api = new InMemoryWorkflowApi();
    const [template] = await api.templates();
    const copy = await api.cloneTemplate(template.code);
    const draft = await api.saveDraft(copy.id, 'name: Broken');
    const result = await api.test(copy.id, draft.version);
    expect(result.issues.length).toBeGreaterThan(0);
    expect(result.version.status).toBe('DRAFT');
    await expect(api.publish(copy.id, draft.version)).rejects.toEqual(
      new WorkflowError('not-tested'),
    );
  });

  it('lists workflows filtered by module and status', async () => {
    const api = new InMemoryWorkflowApi();
    const all = await api.list();
    expect(all.map((w) => w.status)).toEqual(['PUBLISHED', 'TESTED', 'DRAFT']);
    expect((await api.list({ module: 'BIL' })).map((w) => w.name)).toEqual([
      'Discount approval',
      'Refund approval',
    ]);
    expect((await api.list({ status: 'DRAFT' })).map((w) => w.module)).toEqual(['INV']);
  });

  it('clones a template into a new DRAFT version 1', async () => {
    const api = new InMemoryWorkflowApi();
    const [template] = await api.templates();
    const copy = await api.cloneTemplate(template.code);
    expect(copy).toMatchObject({ name: template.name, status: 'DRAFT', version: 1, lastRun: null });
    expect(validateWorkflow((await api.getVersion(copy.id)).text)).toEqual([]);
    await expect(api.cloneTemplate('NO_SUCH')).rejects.toEqual(new WorkflowError('not-found'));
  });

  it('saves edits as a new DRAFT version and never changes the published one', async () => {
    const api = new InMemoryWorkflowApi();
    const [published] = await api.list({ status: 'PUBLISHED' });
    const before = await api.getVersion(published.id);
    const draft = await api.saveDraft(published.id, before.text + '\n');
    expect(draft).toMatchObject({ version: before.version + 1, status: 'DRAFT' });
    expect(await api.getVersion(published.id, before.version)).toEqual(before);
  });

  it('publishes only a TESTED version (BR-HUB-02)', async () => {
    const api = new InMemoryWorkflowApi();
    const [tested] = await api.list({ status: 'TESTED' });
    const [draft] = await api.list({ status: 'DRAFT' });
    await expect(api.publish(draft.id, draft.version)).rejects.toEqual(
      new WorkflowError('not-tested'),
    );
    expect((await api.publish(tested.id, tested.version)).status).toBe('PUBLISHED');
    expect(
      (await api.list({ module: tested.module })).find((w) => w.id === tested.id)?.status,
    ).toBe('PUBLISHED');
  });

  it('moves a saved draft through test to publish (BR-HUB-02 lifecycle)', async () => {
    const api = new InMemoryWorkflowApi();
    const [draft] = await api.list({ status: 'DRAFT' });
    const broken = await api.saveDraft(draft.id, 'name: x');
    const failed = await api.test(draft.id, broken.version);
    expect(failed.version.status).toBe('DRAFT');
    expect(failed.issues.length).toBeGreaterThan(0);
    const fixed = await api.saveDraft(draft.id, VALID);
    expect((await api.test(draft.id, fixed.version)).version.status).toBe('TESTED');
    expect((await api.publish(draft.id, fixed.version)).status).toBe('PUBLISHED');
    await expect(api.test(draft.id, 99)).rejects.toEqual(new WorkflowError('not-found'));
  });

  it('validates through the port and rejects unknown workflows', async () => {
    const api = new InMemoryWorkflowApi();
    expect(await api.validate('name: x\ntrigger: t\nsteps:')).toEqual([
      { line: 3, message: 'steps are required' },
    ]);
    await expect(api.getVersion('missing')).rejects.toEqual(new WorkflowError('not-found'));
    await expect(api.saveDraft('missing', VALID)).rejects.toEqual(new WorkflowError('not-found'));
  });

  it('keeps each adapter instance separate', async () => {
    const one = new InMemoryWorkflowApi();
    const [template] = await one.templates();
    await one.cloneTemplate(template.code);
    expect(await new InMemoryWorkflowApi().list()).toHaveLength(3);
  });
});
