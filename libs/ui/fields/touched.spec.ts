import { type DestroyRef, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { TouchedFollower } from './touched';

/** DestroyRef stand-in: collects callbacks and runs them on destroy(). */
function fakeDestroyRef() {
  const callbacks: (() => void)[] = [];
  const ref = {
    onDestroy: (cb: () => void) => {
      callbacks.push(cb);
      return () => undefined;
    },
    destroyed: false,
  } as unknown as DestroyRef;
  return { ref, destroy: () => callbacks.forEach((cb) => cb()) };
}

describe('touched follower', () => {
  it('follows markAsTouched and reset on the bound control', () => {
    const touched = signal(false);
    const { ref } = fakeDestroyRef();
    const control = new FormControl('');
    new TouchedFollower(touched, ref).follow(control);
    expect(touched()).toBe(false);
    control.markAsTouched();
    expect(touched()).toBe(true);
    control.reset();
    expect(touched()).toBe(false);
  });

  it('takes over a control that is already touched', () => {
    const touched = signal(false);
    const control = new FormControl('');
    control.markAsTouched();
    new TouchedFollower(touched, fakeDestroyRef().ref).follow(control);
    expect(touched()).toBe(true);
  });

  it('subscribes once per control and stops after destroy', () => {
    const touched = signal(false);
    const { ref, destroy } = fakeDestroyRef();
    const follower = new TouchedFollower(touched, ref);
    const control = new FormControl('');
    follower.follow(control);
    follower.follow(control);
    destroy();
    control.markAsTouched();
    expect(touched()).toBe(false);
  });
});
