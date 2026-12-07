import { Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_STORAGE, IDLE_SETTING, IdleSession } from './idle-session';
import { ShellSession } from './shell-session';

const facilityId = '0190a000-0000-7000-8000-000000000001';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

function idleSession(storage = memoryStorage(), userId = 'user-1') {
  const signOut = vi.fn();
  const session = {
    user: signal({ userId }),
    facilities: { current: signal({ id: facilityId, name: 'Main Hospital' }) },
    signOut,
  };
  const idle = runInInjectionContext(
    Injector.create({
      providers: [
        { provide: ShellSession, useValue: session },
        { provide: DRAFT_STORAGE, useValue: storage },
        { provide: IDLE_SETTING, useValue: { sharedTerminal: true } },
        { provide: IdleSession },
      ],
    }),
    () => new IdleSession(),
  );
  return { idle, signOut, storage };
}

describe('IdleSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('warns, then signs out after 15 idle minutes and restores the draft (TC-SHL-04)', () => {
    const { idle, signOut, storage } = idleSession();
    idle.start();
    idle.register('patient-form', () => ({ firstName: 'Test' }));
    vi.advanceTimersByTime(14 * 60_000);
    expect(idle.warning()).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(signOut).toHaveBeenCalledOnce();

    const next = idleSession(storage).idle;
    next.start();
    expect(next.claim('patient-form')).toEqual({ firstName: 'Test' });
    expect(next.restored()).toBeNull();
  });

  it('"Stay signed in" clears the warning and restarts the countdown', () => {
    const { idle, signOut } = idleSession();
    idle.start();
    vi.advanceTimersByTime(14 * 60_000);
    idle.activity();
    expect(idle.warning()).toBe(false);
    vi.advanceTimersByTime(14 * 60_000);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('does not show one user’s draft to another user', () => {
    const { idle, storage } = idleSession();
    idle.start();
    idle.register('patient-form', () => ({ firstName: 'Test' }));
    vi.advanceTimersByTime(15 * 60_000);
    const other = idleSession(storage, 'user-2').idle;
    other.start();
    expect(other.restored()).toBeNull();
  });

  it('saves nothing for a form that was closed before the timeout', () => {
    const { idle, storage } = idleSession();
    idle.start();
    const close = idle.register('patient-form', () => ({ firstName: 'Test' }));
    close();
    vi.advanceTimersByTime(15 * 60_000);
    const next = idleSession(storage).idle;
    next.start();
    expect(next.restored()).toBeNull();
  });

  it('signs out even when a form reader throws, keeping the other drafts', () => {
    const { idle, signOut, storage } = idleSession();
    idle.start();
    idle.register('broken-form', () => {
      throw new Error('reader failed');
    });
    idle.register('patient-form', () => ({ firstName: 'Test' }));
    vi.advanceTimersByTime(15 * 60_000);
    expect(signOut).toHaveBeenCalledOnce();
    const next = idleSession(storage).idle;
    next.start();
    expect(next.claim('patient-form')).toEqual({ firstName: 'Test' });
  });

  it('signs out even when the device storage refuses the draft', () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    const { idle, signOut } = idleSession(storage);
    idle.start();
    idle.register('patient-form', () => ({ firstName: 'Test' }));
    vi.advanceTimersByTime(15 * 60_000);
    expect(signOut).toHaveBeenCalledOnce();
  });
});
