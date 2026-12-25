import { describe, expect, it } from 'vitest';
import {
  applyDisplayPreferences,
  DENSITY_CLASSES,
  defaultDisplayPreferences,
  DisplayPreferenceLoader,
  displayPreferencesKey,
  loadDisplayPreferences,
  parseDisplayPreferences,
  MOTION_CLASSES,
  saveDisplayPreferences,
  TEXT_SIZE_CLASSES,
  type DisplayPreferences,
  type PreferenceStore,
} from './display-preferences';

function root(...initial: string[]) {
  const classes = new Set(initial);
  return {
    classes,
    classList: {
      contains: (name: string) => classes.has(name),
      toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name), on),
    },
  };
}

function memoryStore(): PreferenceStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key) => data.get(key),
    set: async (key, value) => void data.set(key, value),
  };
}

describe('display preferences', () => {
  it('defaults to compact on pointer devices and comfortable on touch', () => {
    expect(defaultDisplayPreferences(false)).toEqual({
      density: 'compact',
      textSize: 'default',
      reducedMotion: 'system',
    });
    expect(defaultDisplayPreferences(true).density).toBe('comfortable');
  });

  it('sets exactly one density and one text size class so they never mix', () => {
    const el = root(DENSITY_CLASSES.comfortable, TEXT_SIZE_CLASSES.large);
    applyDisplayPreferences(el, {
      density: 'compact',
      textSize: 'default',
      reducedMotion: 'system',
    });
    expect([...el.classes]).toEqual([DENSITY_CLASSES.compact]);
    applyDisplayPreferences(el, {
      density: 'comfortable',
      textSize: 'large',
      reducedMotion: 'system',
    });
    expect([...el.classes].sort()).toEqual(
      [DENSITY_CLASSES.comfortable, TEXT_SIZE_CLASSES.large].sort(),
    );
    applyDisplayPreferences(el, { density: 'compact', textSize: 'small', reducedMotion: 'system' });
    expect([...el.classes].sort()).toEqual(
      [DENSITY_CLASSES.compact, TEXT_SIZE_CLASSES.small].sort(),
    );
  });

  it('follows the device motion setting unless the user turns reduction on or off', () => {
    const el = root();
    applyDisplayPreferences(el, { density: 'compact', textSize: 'default', reducedMotion: 'on' });
    expect(el.classes.has(MOTION_CLASSES.on)).toBe(true);
    applyDisplayPreferences(el, { density: 'compact', textSize: 'default', reducedMotion: 'off' });
    expect(el.classes.has(MOTION_CLASSES.on)).toBe(false);
    expect(el.classes.has(MOTION_CLASSES.off)).toBe(true);
    applyDisplayPreferences(el, {
      density: 'compact',
      textSize: 'default',
      reducedMotion: 'system',
    });
    expect(el.classes.has(MOTION_CLASSES.off)).toBe(false);
  });

  it('keeps each user on the device apart under prefs:<user-id>', async () => {
    const store = memoryStore();
    const chosen: DisplayPreferences = {
      density: 'comfortable',
      textSize: 'large',
      reducedMotion: 'system',
    };
    await saveDisplayPreferences(store, 'user-a', chosen);
    expect(displayPreferencesKey('user-a')).toBe('prefs:user-a');
    expect(await loadDisplayPreferences(store, 'user-a', false)).toEqual(chosen);
    expect(await loadDisplayPreferences(store, 'user-b', false)).toEqual(
      defaultDisplayPreferences(false),
    );
  });

  it('falls back to the defaults for unknown or damaged stored values', () => {
    const fallback = defaultDisplayPreferences(false);
    expect(parseDisplayPreferences(undefined, fallback)).toEqual(fallback);
    expect(parseDisplayPreferences('compact', fallback)).toEqual(fallback);
    expect(
      parseDisplayPreferences(
        { density: 'huge', textSize: 'large', reducedMotion: 'always' },
        fallback,
      ),
    ).toEqual({ density: 'compact', textSize: 'large', reducedMotion: 'system' });
  });

  it('uses the defaults when the device store cannot be read', async () => {
    const failing: PreferenceStore = {
      get: async () => {
        throw new Error('blocked');
      },
      set: async () => undefined,
    };
    expect(await loadDisplayPreferences(failing, 'user-a', true)).toEqual(
      defaultDisplayPreferences(true),
    );
  });
});

describe('display preference loader', () => {
  function delayedStore(values: Record<string, unknown>) {
    const pending: Array<() => void> = [];
    const store: PreferenceStore = {
      get: (key) => new Promise((resolve) => pending.push(() => resolve(values[key]))),
      set: async () => undefined,
    };
    return { store, pending };
  }
  const large: DisplayPreferences = {
    density: 'comfortable',
    textSize: 'large',
    reducedMotion: 'system',
  };

  it('returns the newest read and drops a late read for another user', async () => {
    const { store, pending } = delayedStore({ [displayPreferencesKey('a')]: large });
    const loader = new DisplayPreferenceLoader(store, false);
    const first = loader.load('a');
    const second = loader.load('b');
    pending[1]();
    pending[0]();
    expect(await second).toEqual(defaultDisplayPreferences(false));
    expect(await first).toBeNull();
  });

  it('drops a read that finishes after a newer choice was saved', async () => {
    const { store, pending } = delayedStore({ [displayPreferencesKey('a')]: large });
    const loader = new DisplayPreferenceLoader(store, false);
    const read = loader.load('a');
    loader.invalidate();
    pending[0]();
    expect(await read).toBeNull();
  });

  it('returns the stored choice when nothing newer happened', async () => {
    const { store, pending } = delayedStore({ [displayPreferencesKey('a')]: large });
    const loader = new DisplayPreferenceLoader(store, false);
    const read = loader.load('a');
    pending[0]();
    expect(await read).toEqual(large);
  });
});
