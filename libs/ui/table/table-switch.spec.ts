import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { flipSwitch } from './table-switch';

describe('flipSwitch', () => {
  it('asks once and shows the row value until the rows are reloaded', () => {
    const asked: boolean[] = [];
    const checked = signal(true);
    flipSwitch(checked, false, true, (wanted) => asked.push(wanted));
    expect(asked).toEqual([true]);
    expect(checked()).toBe(false);
    // Putting the value back emits the row value again: that is not a request.
    flipSwitch(checked, false, false, (wanted) => asked.push(wanted));
    expect(asked).toEqual([true]);
  });
});
