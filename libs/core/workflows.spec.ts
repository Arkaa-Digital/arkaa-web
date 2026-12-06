import { describe, expect, it } from 'vitest';
import { validateWorkflow } from './workflows';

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
