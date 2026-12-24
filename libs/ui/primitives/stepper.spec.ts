import { describe, expect, it } from 'vitest';
import { stepStates } from './stepper';

describe('stepStates', () => {
  it('marks steps before the current one done and later ones next', () => {
    expect(stepStates(4, 2)).toEqual(['done', 'done', 'current', 'next']);
    expect(stepStates(2, 0)).toEqual(['current', 'next']);
  });
});
