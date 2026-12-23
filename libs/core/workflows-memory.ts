import { Injectable } from '@angular/core';
import {
  validateWorkflow,
  WorkflowApi,
  WorkflowError,
  type WorkflowStatus,
  type WorkflowSummary,
  type WorkflowTemplate,
  type WorkflowVersion,
} from './workflows';

const definition = (name: string, trigger: string, approver: string) => `name: ${name}
trigger: ${trigger}
steps:
  - id: check
    type: condition
    when: amount <= 10
    then: done
    else: approve
  - id: approve
    type: approval
    role: ${approver}
    timeout: PT2H
    next: done
  - id: done
    type: end`;

interface StoredWorkflow extends Omit<WorkflowSummary, 'status' | 'version'> {
  versions: WorkflowVersion[];
}

/** Synthetic workflows only. */
function seed(): StoredWorkflow[] {
  const wf = (
    id: string,
    name: string,
    module: string,
    statuses: WorkflowStatus[],
    lastRun: string | null,
  ): StoredWorkflow => ({
    id,
    name,
    module,
    lastRun,
    versions: statuses.map((status, i) => ({
      workflowId: id,
      version: i + 1,
      status,
      text: definition(name, `${module.toLowerCase()}.request.created.v1`, 'BILLING_MANAGER'),
    })),
  });
  return [
    wf('wf-discount', 'Discount approval', 'BIL', ['RETIRED', 'PUBLISHED'], '2026-12-05T10:15:00Z'),
    wf('wf-refund', 'Refund approval', 'BIL', ['TESTED'], null),
    wf('wf-purchase', 'High-value PO approval', 'INV', ['DRAFT'], null),
  ];
}

const TEMPLATES: WorkflowTemplate[] = [
  { code: 'CRITICAL_VALUE_ESCALATION', name: 'Critical value escalation', module: 'LAB' },
  { code: 'DISCHARGE_CLEARANCE', name: 'Discharge clearance', module: 'IPD' },
];

const summary = ({ versions, ...rest }: StoredWorkflow): WorkflowSummary => {
  const latest = versions.at(-1)!;
  const steps = latest.text.match(/^\s*- id:/gm)?.length ?? 0;
  return { ...rest, status: latest.status, version: latest.version, steps };
};

@Injectable()
export class InMemoryWorkflowApi extends WorkflowApi {
  private readonly workflows = seed();
  private nextId = 1;

  async list(filter: { module?: string; status?: WorkflowStatus } = {}) {
    return this.workflows
      .map(summary)
      .filter(
        (w) =>
          (!filter.module || w.module === filter.module) &&
          (!filter.status || w.status === filter.status),
      );
  }

  async templates() {
    return structuredClone(TEMPLATES);
  }

  async cloneTemplate(code: string) {
    const template = TEMPLATES.find((t) => t.code === code);
    if (!template) throw new WorkflowError('not-found');
    const id = `wf-new-${this.nextId++}`;
    const text = definition(
      template.name,
      `${template.module.toLowerCase()}.request.created.v1`,
      'MEDICAL_SUPERINTENDENT',
    );
    const stored: StoredWorkflow = {
      id,
      name: template.name,
      module: template.module,
      lastRun: null,
      versions: [{ workflowId: id, version: 1, status: 'DRAFT', text }],
    };
    this.workflows.push(stored);
    return summary(stored);
  }

  async getVersion(id: string, version?: number) {
    const versions = this.find(id).versions;
    const found =
      version === undefined ? versions.at(-1) : versions.find((v) => v.version === version);
    if (!found) throw new WorkflowError('not-found');
    return { ...found };
  }

  async validate(text: string) {
    return validateWorkflow(text);
  }

  async saveDraft(id: string, text: string) {
    const versions = this.find(id).versions;
    const draft: WorkflowVersion = {
      workflowId: id,
      version: versions.length + 1,
      status: 'DRAFT',
      text,
    };
    versions.push(draft);
    return { ...draft };
  }

  async test(id: string, version: number) {
    const target = this.find(id).versions.find((v) => v.version === version);
    if (!target) throw new WorkflowError('not-found');
    const issues = validateWorkflow(target.text);
    if (!issues.length && target.status === 'DRAFT') target.status = 'TESTED';
    return { version: { ...target }, issues };
  }

  async publish(id: string, version: number) {
    const versions = this.find(id).versions;
    const target = versions.find((v) => v.version === version);
    if (!target) throw new WorkflowError('not-found');
    if (target.status !== 'TESTED') throw new WorkflowError('not-tested');
    for (const v of versions) if (v.status === 'PUBLISHED') v.status = 'RETIRED';
    target.status = 'PUBLISHED';
    return { ...target };
  }

  private find(id: string): StoredWorkflow {
    const workflow = this.workflows.find((w) => w.id === id);
    if (!workflow) throw new WorkflowError('not-found');
    return workflow;
  }
}
