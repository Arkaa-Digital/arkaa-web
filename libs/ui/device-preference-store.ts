import type { PreferenceStore } from './display-preferences';

const DATABASE = 'arkaa-preferences';
const STORE = 'preferences';

/**
 * WEB-032: preferences kept on this device in IndexedDB (Phase 1 keeps no preferences on the
 * server). When IndexedDB is missing or refused, reads give nothing and writes are dropped, so the
 * defaults apply.
 */
export function devicePreferenceStore(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): PreferenceStore {
  let opening: Promise<IDBDatabase | null> | undefined;
  const database = () =>
    (opening ??= new Promise<IDBDatabase | null>((resolve) => {
      if (!factory) return resolve(null);
      try {
        const request = factory.open(DATABASE, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    }));

  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | undefined> => {
    const db = await database();
    if (!db) return undefined;
    return new Promise<T | undefined>((resolve) => {
      try {
        const request = action(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  };

  return {
    get: (key) => run('readonly', (store) => store.get(key)),
    set: async (key, value) => {
      await run('readwrite', (store) => store.put(value, key));
    },
  };
}
