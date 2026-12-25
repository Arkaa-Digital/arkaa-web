/**
 * WEB-032: density, text size and motion chosen per user in Preferences (standard 04 §1, §2, §9).
 * Each choice switches token variables through one class on <html>; no component logic.
 */
export type Density = 'compact' | 'comfortable';
export type TextSize = 'small' | 'default' | 'large';
/** `system` follows the device setting; `on` always reduces; `off` keeps standard motion. */
export type ReducedMotion = 'system' | 'on' | 'off';

export interface DisplayPreferences {
  density: Density;
  textSize: TextSize;
  reducedMotion: ReducedMotion;
}

export const DENSITY_CLASSES = {
  compact: 'arkaa-compact',
  comfortable: 'arkaa-comfortable',
} as const;

/** Default text size carries no class. */
export const TEXT_SIZE_CLASSES = {
  small: 'arkaa-text-small',
  large: 'arkaa-text-large',
} as const;

export const MOTION_CLASSES = {
  on: 'arkaa-reduced-motion',
  off: 'arkaa-full-motion',
} as const;

interface PreferenceRoot {
  classList: { toggle(name: string, force: boolean): boolean };
}

/** Device storage for preferences (IndexedDB in the browser). */
export interface PreferenceStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

const DENSITIES: readonly Density[] = ['compact', 'comfortable'];
const TEXT_SIZES: readonly TextSize[] = ['small', 'default', 'large'];
const MOTIONS: readonly ReducedMotion[] = ['system', 'on', 'off'];

export function defaultDisplayPreferences(touch: boolean): DisplayPreferences {
  return {
    density: touch ? 'comfortable' : 'compact',
    textSize: 'default',
    reducedMotion: 'system',
  };
}

export function displayPreferencesKey(userId: string): string {
  return `prefs:${userId}`;
}

export function applyDisplayPreferences(root: PreferenceRoot, prefs: DisplayPreferences): void {
  for (const density of DENSITIES) {
    root.classList.toggle(DENSITY_CLASSES[density], prefs.density === density);
  }
  root.classList.toggle(TEXT_SIZE_CLASSES.small, prefs.textSize === 'small');
  root.classList.toggle(TEXT_SIZE_CLASSES.large, prefs.textSize === 'large');
  root.classList.toggle(MOTION_CLASSES.on, prefs.reducedMotion === 'on');
  root.classList.toggle(MOTION_CLASSES.off, prefs.reducedMotion === 'off');
}

/** Keeps each known field, replacing anything unknown or damaged with the fallback. */
export function parseDisplayPreferences(
  value: unknown,
  fallback: DisplayPreferences,
): DisplayPreferences {
  if (typeof value !== 'object' || value === null) return fallback;
  const raw = value as Record<string, unknown>;
  return {
    density: pick(raw['density'], DENSITIES, fallback.density),
    textSize: pick(raw['textSize'], TEXT_SIZES, fallback.textSize),
    reducedMotion: pick(raw['reducedMotion'], MOTIONS, fallback.reducedMotion),
  };
}

export async function loadDisplayPreferences(
  store: PreferenceStore,
  userId: string,
  touch: boolean,
): Promise<DisplayPreferences> {
  const fallback = defaultDisplayPreferences(touch);
  try {
    return parseDisplayPreferences(await store.get(displayPreferencesKey(userId)), fallback);
  } catch {
    return fallback;
  }
}

export async function saveDisplayPreferences(
  store: PreferenceStore,
  userId: string,
  prefs: DisplayPreferences,
): Promise<void> {
  await store.set(displayPreferencesKey(userId), { ...prefs });
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Keeps only the newest preference read (WEB-032 AC 2). A read that finishes after another user
 * signed in, or after the user saved a newer choice, is dropped so it cannot restore an earlier or
 * another user's choice.
 */
export class DisplayPreferenceLoader {
  private generation = 0;

  constructor(
    private readonly store: PreferenceStore,
    private readonly touch: boolean,
  ) {}

  /** Resolves to the user's choice, or to null when a newer read or a save made it stale. */
  async load(userId: string): Promise<DisplayPreferences | null> {
    const mine = ++this.generation;
    const prefs = await loadDisplayPreferences(this.store, userId, this.touch);
    return mine === this.generation ? prefs : null;
  }

  /** A choice made on screen wins over any read still in flight. */
  invalidate(): void {
    this.generation++;
  }
}
