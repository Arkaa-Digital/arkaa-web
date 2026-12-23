/** HUB: workflow definitions edited as text (HUB-S01/S02); lifecycle DRAFT → TESTED → PUBLISHED. */
export type WorkflowStatus = 'DRAFT' | 'TESTED' | 'PUBLISHED' | 'RETIRED';

export interface WorkflowSummary {
  id: string;
  name: string;
  module: string;
  /** Status and number of the latest version. */
  status: WorkflowStatus;
  version: number;
  /** Steps in the latest version, when known. */
  steps?: number;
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
    const field = /^\s*([\w-]+):\s*(.*)$/.exec(item ? (item[1] ?? '') : raw);
    if (!field) return issues.push({ line, message: 'Expected "field: value"' });
    const key = field[1] ?? '';
    const value = field[2] ?? '';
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
