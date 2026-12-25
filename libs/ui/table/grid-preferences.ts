import { InjectionToken } from '@angular/core';
import type { PreferenceStore } from '../display-preferences';
import type { TableSort } from './table-sort';

/**
 * WEB-035: grid choices kept per user per grid on this device (standard 04 §5), under
 * `grid:<screen-id>:<user-id>` in the device preference store. Nothing is sent to a server.
 */
export type GridTextStep = -1 | 0 | 1;
export type GridPageSize = 25 | 50 | 100;

export interface GridPreferences {
  hidden: string[];
  widths: Record<string, number>;
  sort: TableSort | null;
  pageSize: GridPageSize;
  textStep: GridTextStep;
}

export const DEFAULT_GRID_PREFERENCES: GridPreferences = Object.freeze({
  hidden: [],
  widths: {},
  sort: null,
  pageSize: 50,
  textStep: 0,
}) as GridPreferences;

export const GRID_PAGE_SIZES: readonly GridPageSize[] = [25, 50, 100];
export const GRID_MIN_WIDTH = 64;
export const GRID_MAX_WIDTH = 640;
/** Arrow keys on a column's resize handle move its edge by this much. */
export const GRID_WIDTH_STEP = 16;

/** A column width the user dragged or keyed to, kept between the minimum and maximum. */
export function clampGridWidth(width: number): number {
  return Math.round(Math.max(GRID_MIN_WIDTH, Math.min(GRID_MAX_WIDTH, width)));
}

/** Sets or, with null (double-click to fit), clears one column's width. */
export function withWidth(
  widths: Readonly<Record<string, number>>,
  key: string,
  width: number | null,
): Record<string, number> {
  const next = { ...widths };
  if (width === null) delete next[key];
  else next[key] = clampGridWidth(width);
  return next;
}

/** Where a grid keeps its choices and whose they are; screens without it keep nothing. */
export interface GridPreferenceScope {
  store: PreferenceStore;
  /** The signed-in user, or null before sign-in (nothing is read or written then). */
  userId(): string | null;
}

export const GRID_PREFERENCE_SCOPE = new InjectionToken<GridPreferenceScope>(
  'GRID_PREFERENCE_SCOPE',
);

export function gridPreferencesKey(gridId: string, userId: string): string {
  return `grid:${gridId}:${userId}`;
}

const TEXT_METRICS: Record<GridTextStep, { textClass: string; rowPx: number }> = {
  [-1]: { textClass: 'text-grid-small', rowPx: 28 },
  0: { textClass: 'text-grid', rowPx: 32 },
  1: { textClass: 'text-grid-large', rowPx: 36 },
};

/** A- / A+: 12, 13 or 14 px text with 28, 32 or 36 px rows. */
export function gridTextMetrics(step: GridTextStep): { textClass: string; rowPx: number } {
  return { ...TEXT_METRICS[step] };
}

export function stepGridText(step: GridTextStep, delta: -1 | 1): GridTextStep {
  return Math.max(-1, Math.min(1, step + delta)) as GridTextStep;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads stored choices defensively: unknown columns, odd widths and values outside the allowed
 * sets are dropped, and a grid never comes back with every column hidden.
 */
export function parseGridPreferences(
  raw: unknown,
  columns: readonly { key: string }[],
): GridPreferences {
  if (!isRecord(raw)) return { ...DEFAULT_GRID_PREFERENCES };
  const known = new Set(columns.map((column) => String(column.key)));

  let hidden = Array.isArray(raw['hidden'])
    ? raw['hidden'].filter((key): key is string => typeof key === 'string' && known.has(key))
    : [];
  if (known.size > 0 && new Set(hidden).size >= known.size) hidden = [];

  const widths: Record<string, number> = {};
  if (isRecord(raw['widths'])) {
    for (const [key, width] of Object.entries(raw['widths'])) {
      if (!known.has(key) || typeof width !== 'number' || !Number.isFinite(width)) continue;
      widths[key] = clampGridWidth(width);
    }
  }

  const rawSort = raw['sort'];
  const sort: TableSort | null =
    isRecord(rawSort) &&
    typeof rawSort['key'] === 'string' &&
    known.has(rawSort['key']) &&
    (rawSort['direction'] === 'asc' || rawSort['direction'] === 'desc')
      ? { key: rawSort['key'], direction: rawSort['direction'] as TableSort['direction'] }
      : null;

  const pageSize = GRID_PAGE_SIZES.includes(raw['pageSize'] as GridPageSize)
    ? (raw['pageSize'] as GridPageSize)
    : DEFAULT_GRID_PREFERENCES.pageSize;
  const textStep = ([-1, 0, 1] as unknown[]).includes(raw['textStep'])
    ? (raw['textStep'] as GridTextStep)
    : DEFAULT_GRID_PREFERENCES.textStep;

  return { hidden: [...new Set(hidden)], widths, sort, pageSize, textStep };
}

export async function loadGridPreferences(
  store: PreferenceStore,
  gridId: string,
  userId: string,
  columns: readonly { key: string }[],
): Promise<GridPreferences> {
  try {
    return parseGridPreferences(await store.get(gridPreferencesKey(gridId, userId)), columns);
  } catch {
    return { ...DEFAULT_GRID_PREFERENCES };
  }
}

/** Writes the newest choice after a short pause, so dragging a column writes once. */
export class GridPreferenceSaver {
  private pending: { key: string; value: GridPreferences } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private readonly store: PreferenceStore,
    private readonly delayMs = 250,
  ) {}

  save(gridId: string, userId: string, prefs: GridPreferences): void {
    this.pending = {
      key: gridPreferencesKey(gridId, userId),
      value: structuredClone(prefs),
    };
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.write(), this.delayMs);
  }

  /** Writes any waiting choice now (tests, and before the grid goes away). */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    await this.write();
  }

  private write(): Promise<void> {
    const next = this.pending;
    this.pending = null;
    if (next) {
      this.writing = this.writing.then(() =>
        this.store.set(next.key, next.value).catch(() => undefined),
      );
    }
    return this.writing;
  }
}

/**
 * Reads a grid's stored choices and saves later changes for the same grid and user. A change is
 * saved only once the stored choices were read, so a slow read can never be overwritten by the
 * defaults, and a read that finishes after another user or grid took over is dropped.
 */
export class GridPreferenceSync {
  private attempt = 0;
  private readyFor: string | null = null;
  private readonly saver: GridPreferenceSaver | null;

  constructor(
    private readonly scope: GridPreferenceScope | null,
    delayMs?: number,
  ) {
    this.saver = scope ? new GridPreferenceSaver(scope.store, delayMs) : null;
  }

  /** The stored choices, or null when nothing is kept or a newer read took over. */
  async restore(
    gridId: string | null,
    columns: readonly { key: string }[],
  ): Promise<GridPreferences | null> {
    const attempt = ++this.attempt;
    this.readyFor = null;
    const userId = this.scope?.userId() ?? null;
    if (!this.scope || !gridId || !userId) return null;
    const prefs = await loadGridPreferences(this.scope.store, gridId, userId, columns);
    if (attempt !== this.attempt) return null;
    this.readyFor = gridPreferencesKey(gridId, userId);
    return prefs;
  }

  changed(gridId: string | null, prefs: GridPreferences): void {
    const userId = this.scope?.userId() ?? null;
    if (!gridId || !userId || this.readyFor !== gridPreferencesKey(gridId, userId)) return;
    this.saver?.save(gridId, userId, prefs);
  }

  flush(): Promise<void> {
    return this.saver?.flush() ?? Promise.resolve();
  }
}
