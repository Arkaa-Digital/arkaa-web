import { describe, expect, it } from 'vitest';
import { durationText, editorIntro, readable, stepLines } from './editor-view';

const text = `name: Discount approval
trigger: bil.request.created.v1
steps:
  - id: check
    type: condition
    when: amount <= 10
    then: done
    else: approve
  - id: approve
    type: approval
    role: BILLING_MANAGER
    timeout: PT2H
    next: done
  - id: done
    type: end`;

describe('workflow editor view (DOC-007 08b)', () => {
  it('describes each step in words, without codes', () => {
    const lines = stepLines(text);
    expect(lines).toEqual([
      { title: 'Starts on a request', detail: 'Starts the workflow' },
      {
        title: 'Check',
        detail: 'Continues to Done when amount <= 10, otherwise Approve',
      },
      { title: 'Approve', detail: 'Approval by Billing manager, due in 2 hours, then Done' },
      { title: 'Done', detail: 'Finish' },
    ]);
    expect(JSON.stringify(lines)).not.toMatch(/BILLING_MANAGER|PT2H|bil\.request/);
  });

  it('reads durations and codes as words', () => {
    expect(durationText('PT30M')).toBe('30 minutes');
    expect(durationText('P1DT1H')).toBe('1 day 1 hour');
    expect(durationText('soon')).toBe('soon');
    expect(readable('BILLING_MANAGER')).toBe('Billing manager');
  });

  it('says which version is live and what the edit becomes', () => {
    expect(editorIntro({ version: 2, status: 'PUBLISHED' }, 2)).toBe(
      'Version 2 is live. Your changes become a draft of version 3; nothing changes until you publish.',
    );
    expect(editorIntro({ version: 4, status: 'DRAFT' }, 3)).toBe(
      'Version 3 is live. You are editing a draft of version 4; nothing changes until you publish.',
    );
    expect(editorIntro({ version: 1, status: 'TESTED' }, null)).toBe(
      'Not live yet. You are editing a tested draft of version 1; nothing changes until you publish.',
    );
  });
});
