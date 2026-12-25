import { describe, expect, it } from 'vitest';
import type { PreferenceStore } from '../display-preferences';
import {
  DEFAULT_GRID_PREFERENCES,
  GridPreferenceSaver,
  GridPreferenceSync,
  clampGridWidth,
  withWidth,
  gridPreferencesKey,
  gridTextMetrics,
  loadGridPreferences,
  parseGridPreferences,
  stepGridText,
} from './grid-preferences';

const columns = [{ key: 'uhid' }, { key: 'name' }, { key: 'mobile' }];

function memoryStore(): PreferenceStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key) => structuredClone(data.get(key)),
    set: async (key, value) => void data.set(key, structuredClone(value)),
  };
}

describe('grid preferences', () => {
  it('keys preferences per grid and per user', () => {
    expect(gridPreferencesKey('patients', 'user-a')).toBe('grid:patients:user-a');
    expect(gridPreferencesKey('patients', 'user-b')).not.toBe(
      gridPreferencesKey('patients', 'user-a'),
    );
    expect(gridPreferencesKey('users', 'user-a')).not.toBe(
      gridPreferencesKey('patients', 'user-a'),
    );
  });

  it('maps A- / A+ steps to 12, 13 and 14 px text with 28, 32 and 36 px rows (AC 2)', () => {
    expect(gridTextMetrics(-1)).toEqual({ textClass: 'text-grid-small', rowPx: 28 });
    expect(gridTextMetrics(0)).toEqual({ textClass: 'text-grid', rowPx: 32 });
    expect(gridTextMetrics(1)).toEqual({ textClass: 'text-grid-large', rowPx: 36 });
  });

  it('stops A+ at the largest and A- at the smallest step', () => {
    expect(stepGridText(0, 1)).toBe(1);
    expect(stepGridText(1, 1)).toBe(1);
    expect(stepGridText(0, -1)).toBe(-1);
    expect(stepGridText(-1, -1)).toBe(-1);
  });

  it('keeps only known columns, sane widths and allowed values', () => {
    const parsed = parseGridPreferences(
      {
        hidden: ['mobile', 'gone', 7],
        widths: { name: 260, uhid: 10, mobile: 99999, gone: 120, bad: 'x' },
        sort: { key: 'name', direction: 'desc' },
        pageSize: 100,
        textStep: 1,
      },
      columns,
    );
    expect(parsed).toEqual({
      hidden: ['mobile'],
      widths: { name: 260, uhid: 64, mobile: 640 },
      sort: { key: 'name', direction: 'desc' },
      pageSize: 100,
      textStep: 1,
    });
  });

  it('falls back to defaults for anything malformed', () => {
    expect(parseGridPreferences(undefined, columns)).toEqual(DEFAULT_GRID_PREFERENCES);
    expect(parseGridPreferences('x', columns)).toEqual(DEFAULT_GRID_PREFERENCES);
    expect(
      parseGridPreferences(
        { sort: { key: 'gone', direction: 'asc' }, pageSize: 7, textStep: 5, hidden: 'mobile' },
        columns,
      ),
    ).toEqual(DEFAULT_GRID_PREFERENCES);
    expect(
      parseGridPreferences({ sort: { key: 'name', direction: 'sideways' } }, columns).sort,
    ).toBeNull();
  });

  it('never hides every column', () => {
    const parsed = parseGridPreferences({ hidden: ['uhid', 'name', 'mobile'] }, columns);
    expect(parsed.hidden).toEqual([]);
  });

  it('loads what was saved for that grid and user only (AC 2, AC 3)', async () => {
    const store = memoryStore();
    const saver = new GridPreferenceSaver(store, 0);
    saver.save('patients', 'user-a', {
      ...DEFAULT_GRID_PREFERENCES,
      hidden: ['mobile'],
      widths: { name: 300 },
      textStep: 1,
    });
    await saver.flush();
    const mine = await loadGridPreferences(store, 'patients', 'user-a', columns);
    expect(mine).toMatchObject({ hidden: ['mobile'], widths: { name: 300 }, textStep: 1 });
    expect(await loadGridPreferences(store, 'patients', 'user-b', columns)).toEqual(
      DEFAULT_GRID_PREFERENCES,
    );
    expect(await loadGridPreferences(store, 'users', 'user-a', columns)).toEqual(
      DEFAULT_GRID_PREFERENCES,
    );
  });

  it('writes only the newest choice when several come quickly', async () => {
    const store = memoryStore();
    let writes = 0;
    const counting: PreferenceStore = {
      get: store.get,
      set: async (key, value) => {
        writes++;
        await store.set(key, value);
      },
    };
    const saver = new GridPreferenceSaver(counting, 20);
    saver.save('patients', 'user-a', { ...DEFAULT_GRID_PREFERENCES, textStep: 1 });
    saver.save('patients', 'user-a', { ...DEFAULT_GRID_PREFERENCES, textStep: -1 });
    await saver.flush();
    expect(writes).toBe(1);
    expect(store.data.get('grid:patients:user-a')).toMatchObject({ textStep: -1 });
  });

  it('defaults when the store fails to read', async () => {
    const failing: PreferenceStore = {
      get: () => Promise.reject(new Error('refused')),
      set: () => Promise.reject(new Error('refused')),
    };
    expect(await loadGridPreferences(failing, 'patients', 'user-a', columns)).toEqual(
      DEFAULT_GRID_PREFERENCES,
    );
    const saver = new GridPreferenceSaver(failing, 0);
    saver.save('patients', 'user-a', DEFAULT_GRID_PREFERENCES);
    await expect(saver.flush()).resolves.toBeUndefined();
  });
});

describe('grid preference sync', () => {
  const scope = (store: PreferenceStore, user: () => string | null) => ({ store, userId: user });

  it('restores what the same user chose on the same grid (AC 2, AC 3)', async () => {
    const store = memoryStore();
    const first = new GridPreferenceSync(
      scope(store, () => 'user-a'),
      0,
    );
    expect(await first.restore('patients', columns)).toEqual(DEFAULT_GRID_PREFERENCES);
    first.changed('patients', { ...DEFAULT_GRID_PREFERENCES, hidden: ['mobile'], textStep: 1 });
    await first.flush();

    const again = new GridPreferenceSync(
      scope(store, () => 'user-a'),
      0,
    );
    expect(await again.restore('patients', columns)).toMatchObject({
      hidden: ['mobile'],
      textStep: 1,
    });
    const other = new GridPreferenceSync(
      scope(store, () => 'user-b'),
      0,
    );
    expect(await other.restore('patients', columns)).toEqual(DEFAULT_GRID_PREFERENCES);
  });

  it('saves nothing before the stored choices were read', async () => {
    const store = memoryStore();
    const sync = new GridPreferenceSync(
      scope(store, () => 'user-a'),
      0,
    );
    sync.changed('patients', { ...DEFAULT_GRID_PREFERENCES, textStep: -1 });
    await sync.flush();
    expect(store.data.size).toBe(0);
  });

  it('drops a read that finished after another user signed in', async () => {
    const store = memoryStore();
    await store.set('grid:patients:user-a', { textStep: 1 });
    let user = 'user-a';
    const sync = new GridPreferenceSync(
      scope(store, () => user),
      0,
    );
    const stale = sync.restore('patients', columns);
    user = 'user-b';
    const fresh = sync.restore('patients', columns);
    expect(await stale).toBeNull();
    expect(await fresh).toEqual(DEFAULT_GRID_PREFERENCES);
    sync.changed('patients', { ...DEFAULT_GRID_PREFERENCES, textStep: -1 });
    await sync.flush();
    expect(store.data.get('grid:patients:user-a')).toEqual({ textStep: 1 });
    expect(store.data.get('grid:patients:user-b')).toMatchObject({ textStep: -1 });
  });

  it('keeps nothing without a scope, a grid id or a signed-in user', async () => {
    const store = memoryStore();
    expect(await new GridPreferenceSync(null).restore('patients', columns)).toBeNull();
    const anonymous = new GridPreferenceSync(
      scope(store, () => null),
      0,
    );
    expect(await anonymous.restore('patients', columns)).toBeNull();
    anonymous.changed('patients', DEFAULT_GRID_PREFERENCES);
    const unnamed = new GridPreferenceSync(
      scope(store, () => 'user-a'),
      0,
    );
    expect(await unnamed.restore(null, columns)).toBeNull();
    unnamed.changed(null, DEFAULT_GRID_PREFERENCES);
    await anonymous.flush();
    await unnamed.flush();
    await new GridPreferenceSync(null).flush();
    expect(store.data.size).toBe(0);
  });
});

describe('column widths', () => {
  it('keeps a dragged width between 64 and 640 px', () => {
    expect(clampGridWidth(10)).toBe(64);
    expect(clampGridWidth(200.4)).toBe(200);
    expect(clampGridWidth(5000)).toBe(640);
  });

  it('sets one width and clears it again on double-click to fit', () => {
    const widened = withWidth({ uhid: 120 }, 'name', 300);
    expect(widened).toEqual({ uhid: 120, name: 300 });
    expect(withWidth(widened, 'name', null)).toEqual({ uhid: 120 });
  });
});
