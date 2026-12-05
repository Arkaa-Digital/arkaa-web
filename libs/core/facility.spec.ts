import { describe, expect, it } from 'vitest';
import { FacilityStore, type Facility } from './facility';

const main: Facility = { id: '0190a000-0000-7000-8000-000000000001', name: 'Main Hospital' };
const clinic: Facility = { id: '0190a000-0000-7000-8000-000000000002', name: 'City Clinic' };

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
}

describe('FacilityStore', () => {
  it('selects the only facility automatically', () => {
    const store = new FacilityStore(memoryStorage());
    store.load('user-1', [main]);
    expect(store.current()).toEqual(main);
  });

  it('asks the user to pick when there are several and nothing is remembered', () => {
    const store = new FacilityStore(memoryStorage());
    store.load('user-1', [main, clinic]);
    expect(store.current()).toBeNull();
  });

  it('remembers the last choice per user on this device', () => {
    const storage = memoryStorage();
    const first = new FacilityStore(storage);
    first.load('user-1', [main, clinic]);
    first.select(clinic.id);
    const next = new FacilityStore(storage);
    next.load('user-1', [main, clinic]);
    expect(next.current()).toEqual(clinic);
    const otherUser = new FacilityStore(storage);
    otherUser.load('user-2', [main, clinic]);
    expect(otherUser.current()).toBeNull();
  });

  it('ignores a remembered facility the user no longer has and rejects unknown ids', () => {
    const storage = memoryStorage();
    storage.setItem('arkaa.facility.user-1', clinic.id);
    const store = new FacilityStore(storage);
    store.load('user-1', [main]);
    expect(store.current()).toEqual(main);
    expect(() => store.select('not-mine')).toThrow();
  });
});
