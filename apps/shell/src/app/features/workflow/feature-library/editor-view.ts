import type { WorkflowStatus } from '@arkaa/core';

/** One step of the side list in DOC-007 08b: a readable title and what the step does. */
export interface StepLine {
  title: string;
  detail: string;
}

/** "BILLING_MANAGER" → "Billing manager"; codes are never shown in the step list. */
export function readable(code: string): string {
  const words = code
    .replace(/[-_.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** ISO-8601 durations as people say them: PT2H → "2 hours", PT30M → "30 minutes", P1D → "1 day". */
export function durationText(value: string): string {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(value.trim());
  if (!match || !(match[1] || match[2] || match[3])) return value;
  const part = (n: string | undefined, unit: string) =>
    n ? `${Number(n)} ${unit}${Number(n) === 1 ? '' : 's'}` : '';
  return [part(match[1], 'day'), part(match[2], 'hour'), part(match[3], 'minute')]
    .filter(Boolean)
    .join(' ');
}

const TYPE_TEXT: Record<string, string> = {
  condition: 'Check',
  'service-call': 'Call a service',
  approval: 'Approval',
  task: 'Task',
  timer: 'Wait',
  notification: 'Notify',
  connector: 'Send to a connected system',
  transform: 'Transform data',
  'set-field': 'Set a field',
  'emit-event': 'Announce an event',
  end: 'Finish',
};

/** Step list for the side panel: the trigger, then each step in a sentence (DOC-007 08b). */
export function stepLines(text: string): StepLine[] {
  const lines: StepLine[] = [];
  const steps: Map<string, string>[] = [];
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const item = /^ {2}- (.*)$/.exec(raw);
    const field = /^\s*([\w-]+):\s*(.*)$/.exec(item ? (item[1] ?? '') : raw);
    if (!field) continue;
    const [, key = '', value = ''] = field;
    if (!/^\s/.test(raw)) {
      if (key === 'trigger' && value.trim())
        lines.push({ title: 'Starts on a request', detail: 'Starts the workflow' });
      continue;
    }
    if (item) steps.push(new Map());
    steps.at(-1)?.set(key, value.trim());
  }
  const titles = new Map(steps.map((s) => [s.get('id') ?? '', readable(s.get('id') ?? 'step')]));
  const name = (id: string | undefined) => (id ? (titles.get(id) ?? readable(id)) : '');
  for (const step of steps) {
    const type = step.get('type') ?? '';
    const parts: string[] = [];
    if (type === 'condition') {
      parts.push(`Continues to ${name(step.get('then'))} when ${step.get('when') ?? ''}`);
      if (step.get('else')) parts.push(`otherwise ${name(step.get('else'))}`);
    } else if (type === 'approval' || type === 'task') {
      parts.push(`${TYPE_TEXT[type]} by ${readable(step.get('role') ?? 'an assigned user')}`);
      if (step.get('timeout')) parts.push(`due in ${durationText(step.get('timeout')!)}`);
    } else {
      parts.push(TYPE_TEXT[type] ?? 'Step');
    }
    if (step.get('next')) parts.push(`then ${name(step.get('next'))}`);
    lines.push({ title: name(step.get('id')), detail: parts.join(', ') });
  }
  return lines;
}

/** Page description under the title (DOC-007 08b). */
export function editorIntro(
  latest: { version: number; status: WorkflowStatus },
  liveVersion: number | null,
): string {
  if (latest.status === 'PUBLISHED')
    return `Version ${latest.version} is live. Your changes become a draft of version ${latest.version + 1}; nothing changes until you publish.`;
  if (latest.status === 'RETIRED') return `Version ${latest.version} is retired.`;
  const live = liveVersion ? `Version ${liveVersion} is live. ` : 'Not live yet. ';
  const state = latest.status === 'TESTED' ? 'a tested draft' : 'a draft';
  return `${live}You are editing ${state} of version ${latest.version}; nothing changes until you publish.`;
}

/** Version status in words for the Versions tab. */
export const VERSION_TEXT: Record<WorkflowStatus, string> = {
  PUBLISHED: 'Live',
  TESTED: 'Tested',
  DRAFT: 'Draft',
  RETIRED: 'Retired',
};
