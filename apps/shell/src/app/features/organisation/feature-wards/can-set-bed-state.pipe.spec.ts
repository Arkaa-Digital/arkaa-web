import { describe, expect, it } from 'vitest';
import type { Bed } from '@arkaa/core';
import { CanSetBedStatePipe } from './can-set-bed-state.pipe';

const bed = (state: Bed['state']) => ({ state }) as Bed;

describe('CanSetBedStatePipe', () => {
  const pipe = new CanSetBedStatePipe();

  it('offers block and maintenance on an active bed', () => {
    expect(pipe.transform(bed('ACTIVE'), 'BLOCKED')).toBe(true);
    expect(pipe.transform(bed('ACTIVE'), 'MAINTENANCE')).toBe(true);
    expect(pipe.transform(bed('ACTIVE'), 'ACTIVE')).toBe(false);
  });

  it('offers return to active on a blocked bed and nothing on a retired bed', () => {
    expect(pipe.transform(bed('BLOCKED'), 'ACTIVE')).toBe(true);
    expect(pipe.transform(bed('BLOCKED'), 'BLOCKED')).toBe(false);
    expect(pipe.transform(bed('RETIRED'), 'ACTIVE')).toBe(false);
  });
});
