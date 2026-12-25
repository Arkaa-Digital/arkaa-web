import type { WritableSignal } from '@angular/core';

/**
 * A switch cell asks for a change and shows the row's value again until the rows are reloaded.
 * Putting the value back emits once more with the row's value, which is not a request.
 */
export function flipSwitch(
  checked: WritableSignal<boolean>,
  value: boolean,
  wanted: boolean,
  ask: (checked: boolean) => void,
): void {
  if (wanted === value) return;
  ask(wanted);
  checked.set(value);
}
