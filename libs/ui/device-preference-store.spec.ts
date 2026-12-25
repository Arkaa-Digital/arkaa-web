import { describe, expect, it } from 'vitest';
import { devicePreferenceStore } from './device-preference-store';

type Handler = (() => void) | null;

function request<T>(produce: () => T, fail = false) {
  const req = { result: undefined as T, onsuccess: null as Handler, onerror: null as Handler };
  queueMicrotask(() => {
    if (fail) return req.onerror?.();
    req.result = produce();
    req.onsuccess?.();
  });
  return req;
}

/** A minimal in-memory stand-in for IndexedDB: one database, one object store. */
function fakeFactory(options: { failOpen?: boolean; failWrite?: boolean } = {}) {
  const data = new Map<string, unknown>();
  let created = false;
  const db = {
    createObjectStore: () => (created = true),
    transaction: () => ({
      objectStore: () => ({
        get: (key: string) => request(() => structuredClone(data.get(key))),
        put: (value: unknown, key: string) =>
          request(() => void data.set(key, structuredClone(value)), options.failWrite),
      }),
    }),
  };
  const factory = {
    open: () => {
      const req = {
        result: db,
        onupgradeneeded: null as Handler,
        onsuccess: null as Handler,
        onerror: null as Handler,
        onblocked: null as Handler,
      };
      queueMicrotask(() => {
        if (options.failOpen) return req.onerror?.();
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
  return { data, factory: factory as unknown as IDBFactory, created: () => created };
}

describe('device preference store', () => {
  it('keeps values per key on the device', async () => {
    const fake = fakeFactory();
    const store = devicePreferenceStore(fake.factory);
    await store.set('prefs:user-a', { density: 'comfortable' });
    expect(fake.created()).toBe(true);
    expect(await store.get('prefs:user-a')).toEqual({ density: 'comfortable' });
    expect(await store.get('prefs:user-b')).toBeUndefined();
  });

  it('reads nothing and drops writes when IndexedDB is missing or refused', async () => {
    for (const store of [
      devicePreferenceStore(undefined),
      devicePreferenceStore(fakeFactory({ failOpen: true }).factory),
      devicePreferenceStore({
        open: () => {
          throw new Error('blocked');
        },
      } as unknown as IDBFactory),
    ]) {
      await store.set('prefs:user-a', { density: 'comfortable' });
      expect(await store.get('prefs:user-a')).toBeUndefined();
    }
  });

  it('does not fail when a write is refused', async () => {
    const fake = fakeFactory({ failWrite: true });
    const store = devicePreferenceStore(fake.factory);
    await expect(store.set('prefs:user-a', { textSize: 'large' })).resolves.toBeUndefined();
    expect(fake.data.size).toBe(0);
  });
});
