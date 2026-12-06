import { Injectable } from '@angular/core';

/** HUB: workflow definitions edited as text (HUB-S01/S02); lifecycle DRAFT → TESTED → PUBLISHED. */
export type WorkflowStatus = 'DRAFT' | 'TESTED' | 'PUBLISHED' | 'RETIRED';

export interface WorkflowSummary {
  id: string;
  name: string;
  module: string;
  /** Status and number of the latest version. */
  status: WorkflowStatus;
  version: number;
  lastRun: string | null;
}

export interface WorkflowVersion {
  workflowId: string;
  version: number;
  status: WorkflowStatus;
  text: string;
}

export interface WorkflowTemplate {
  code: string;
  name: string;
  module: string;
}

export interface WorkflowIssue {
  line: number;
  message: string;
}

export type WorkflowErrorCode = 'not-found' | 'not-tested';

export class WorkflowError extends Error {
  constructor(readonly code: WorkflowErrorCode) {
    super(
      code === 'not-tested'
        ? 'Only a TESTED version can be published. Validate and test it first.'
        : 'Workflow not found.',
    );
  }
}

/** Port for HUB-S01/S02; WEB-008 provides the HTTP adapter from CORE-016. */
export abstract class WorkflowApi {
  abstract list(filter?: { module?: string; status?: WorkflowStatus }): Promise<WorkflowSummary[]>;
  abstract templates(): Promise<WorkflowTemplate[]>;
  abstract cloneTemplate(code: string): Promise<WorkflowSummary>;
  /** The latest version unless a version number is given. */
  abstract getVersion(id: string, version?: number): Promise<WorkflowVersion>;
  abstract validate(text: string): Promise<WorkflowIssue[]>;
  /** Saves the text as a new DRAFT version; existing versions never change. */
  abstract saveDraft(id: string, text: string): Promise<WorkflowVersion>;
  /**
   * Test run of a DRAFT version (BR-HUB-02): a version without validation issues becomes TESTED.
   * The in-memory adapter checks validation only; WEB-008 runs the CORE-016 dry run here.
   */
  abstract test(
    id: string,
    version: number,
  ): Promise<{ version: WorkflowVersion; issues: WorkflowIssue[] }>;
  /** BR-HUB-02: only a TESTED version can be published. */
  abstract publish(id: string, version: number): Promise<WorkflowVersion>;
}

const TOP_FIELDS = ['name', 'trigger', 'steps'];
const STEP_FIELDS = ['id', 'type', 'when', 'then', 'else', 'next', 'role', 'timeout', 'connector'];
const STEP_TYPES = [
  'condition',
  'service-call',
  'approval',
  'task',
  'timer',
  'notification',
  'connector',
  'transform',
  'set-field',
  'emit-event',
  'end',
];

interface Step {
  line: number;
  fields: Map<string, { value: string; line: number }>;
}

const balanced = (text: string) => {
  let depth = 0;
  for (const ch of text) {
    depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
    if (depth < 0) return false;
  }
  return depth === 0;
};

/**
 * Checks the text form: known fields and step types, unique step ids, references to existing
 * steps, bracketed conditions and an end step. The server re-checks and compiles CEL (CORE-016).
 */
export function validateWorkflow(text: string): WorkflowIssue[] {
  const issues: WorkflowIssue[] = [];
  const top = new Map<string, number>();
  const steps: Step[] = [];
  text.split('\n').forEach((raw, index) => {
    const line = index + 1;
    if (!raw.trim() || raw.trim().startsWith('#')) return;
    const item = /^ {2}- (.*)$/.exec(raw);
    const field = /^\s*([\w-]+):\s*(.*)$/.exec(item ? item[1] : raw);
    if (!field) return issues.push({ line, message: 'Expected "field: value"' });
    const [, key, value] = field;
    if (item) steps.push({ line, fields: new Map() });
    if (!/^\s/.test(raw)) {
      if (!TOP_FIELDS.includes(key)) issues.push({ line, message: `Unknown field "${key}"` });
      else top.set(key, value.trim() || key === 'steps' ? line : 0);
    } else if (!steps.length) {
      issues.push({ line, message: 'Expected "field: value"' });
    } else if (!STEP_FIELDS.includes(key)) {
      issues.push({ line, message: `Unknown step field "${key}"` });
    } else {
      steps.at(-1)!.fields.set(key, { value: value.trim(), line });
    }
  });
  const ids = new Set<string>();
  for (const step of steps) {
    const id = step.fields.get('id');
    if (!id?.value) issues.push({ line: step.line, message: 'Step needs an id' });
    else if (ids.has(id.value))
      issues.push({ line: id.line, message: `Step id "${id.value}" is used twice` });
    else ids.add(id.value);
    const type = step.fields.get('type');
    if (!type?.value) issues.push({ line: step.line, message: 'Step needs a type' });
    else if (!STEP_TYPES.includes(type.value))
      issues.push({ line: type.line, message: `Unknown step type "${type.value}"` });
    const when = step.fields.get('when');
    if (type?.value === 'condition' && !when?.value)
      issues.push({ line: step.line, message: 'A condition needs "when"' });
    if (when && !balanced(when.value))
      issues.push({ line: when.line, message: 'Unbalanced brackets in the condition' });
  }
  for (const step of steps) {
    for (const ref of ['then', 'else', 'next'].map((k) => step.fields.get(k))) {
      if (ref && !ids.has(ref.value))
        issues.push({ line: ref.line, message: `Step "${ref.value}" does not exist` });
    }
  }
  issues.sort((a, b) => a.line - b.line);
  for (const key of ['name', 'trigger'])
    if (!top.get(key)) issues.push({ line: 1, message: `${key} is required` });
  const stepsLine = top.get('steps') ?? 1;
  if (!steps.length) issues.push({ line: stepsLine, message: 'steps are required' });
  else if (!steps.some((s) => s.fields.get('type')?.value === 'end')) {
    issues.push({ line: stepsLine, message: 'The workflow needs an end step' });
  }
  return issues;
}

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
  return { ...rest, status: latest.status, version: latest.version };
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
