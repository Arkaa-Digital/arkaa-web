import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftStore, IdleTimer, idleMinutes } from './idle';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe('idleMinutes', () => {
  it('defaults to 15 on shared terminals and 60 on personal devices (BR-SHL-02)', () => {
    expect(idleMinutes({ sharedTerminal: true })).toBe(15);
    expect(idleMinutes({ sharedTerminal: false })).toBe(60);
  });

  it('uses a configured value and ignores invalid ones', () => {
    expect(idleMinutes({ sharedTerminal: true, configured: 5 })).toBe(5);
    expect(idleMinutes({ sharedTerminal: true, configured: 0 })).toBe(15);
    expect(idleMinutes({ sharedTerminal: false, configured: Number.NaN })).toBe(60);
  });
});

describe('IdleTimer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function timer(minutes = 15) {
    const events = { warn: vi.fn(), timeout: vi.fn() };
    const idle = new IdleTimer({
      minutes,
      warnSeconds: 60,
      onWarn: events.warn,
      onTimeout: events.timeout,
    });
    return { idle, ...events };
  }

  it('warns one minute before the timeout and then times out (TC-SHL-04)', () => {
    const { idle, warn, timeout } = timer();
    idle.start();
    vi.advanceTimersByTime(14 * 60_000 - 1);
    expect(warn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(warn).toHaveBeenCalledOnce();
    expect(timeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(timeout).toHaveBeenCalledOnce();
  });

  it('restarts the countdown on activity', () => {
    const { idle, warn, timeout } = timer();
    idle.start();
    vi.advanceTimersByTime(13 * 60_000);
    idle.activity();
    vi.advanceTimersByTime(13 * 60_000);
    expect(warn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2 * 60_000);
    expect(timeout).toHaveBeenCalledOnce();
  });

  it('does nothing after stop', () => {
    const { idle, warn, timeout } = timer();
    idle.start();
    idle.stop();
    idle.activity();
    vi.advanceTimersByTime(60 * 60_000);
    expect(warn).not.toHaveBeenCalled();
    expect(timeout).not.toHaveBeenCalled();
  });
});

describe('DraftStore', () => {
  const facility = '0190a000-0000-7000-8000-000000000001';

  it('restores a saved draft for the same user and facility once', () => {
    const drafts = new DraftStore(memoryStorage());
    drafts.save('user-1', facility, {
      'patient-form': { firstName: 'Test', mobile: '9000000001' },
    });
    expect(drafts.take('user-1', facility)).toEqual({
      'patient-form': { firstName: 'Test', mobile: '9000000001' },
    });
    expect(drafts.take('user-1', facility)).toBeNull();
  });

  it('never shows a draft to another user or at another facility', () => {
    const storage = memoryStorage();
    const drafts = new DraftStore(storage);
    drafts.save('user-1', facility, { form: { note: 'synthetic' } });
    expect(drafts.take('user-2', facility)).toBeNull();
    expect(drafts.take('user-1', '0190a000-0000-7000-8000-000000000002')).toBeNull();
    expect(drafts.take('user-1', facility)).not.toBeNull();
  });

  it('discards a draft and skips empty saves', () => {
    const drafts = new DraftStore(memoryStorage());
    drafts.save('user-1', facility, {});
    expect(drafts.take('user-1', facility)).toBeNull();
    drafts.save('user-1', facility, { form: { note: 'synthetic' } });
    drafts.discard('user-1', facility);
    expect(drafts.take('user-1', facility)).toBeNull();
  });

  it('treats unreadable storage as no draft', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => undefined,
    };
    const drafts = new DraftStore(broken);
    expect(() => drafts.save('user-1', facility, { form: { note: 'x' } })).not.toThrow();
    expect(drafts.take('user-1', facility)).toBeNull();
    const corrupt = memoryStorage();
    corrupt.setItem(`arkaa.draft.user-1.${facility}`, '{not json');
    expect(new DraftStore(corrupt).take('user-1', facility)).toBeNull();
  });
});
