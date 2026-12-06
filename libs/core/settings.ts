/** CFG: typed settings with tenant → facility → department overrides (BR-CFG-01/02). */
export type SettingType = 'number' | 'boolean' | 'enum' | 'duration';
export type SettingValue = number | boolean | string;
export type OverrideLevel = 'tenant' | 'facility' | 'department';

export interface SettingKey {
  key: string;
  name: string;
  module: string;
  description: string;
  type: SettingType;
  defaultValue: SettingValue;
  /** Range for number keys, in minutes for duration keys. */
  min?: number;
  max?: number;
  options?: string[];
  /** Tax and numbering keys need a second approver before a change is active. */
  requiresApproval: boolean;
}

export interface SettingOverride {
  level: OverrideLevel;
  /** Facility or department id; null for the tenant level. */
  scopeId: string | null;
  scopeName: string;
  /** Active value; null while only a pending value exists. */
  value: SettingValue | null;
  pendingValue: SettingValue | null;
  version: number;
}

export interface SettingDetail {
  key: SettingKey;
  overrides: SettingOverride[];
}

export interface SettingScope {
  facilityId?: string;
  departmentId?: string;
}

export interface EffectiveSetting {
  value: SettingValue;
  level: OverrideLevel | 'default';
  scopeName: string | null;
}

export interface OverrideChange {
  level: OverrideLevel;
  scopeId: string | null;
  value: SettingValue;
  /** Version the admin edited; 0 when no override existed at that level. */
  expectedVersion: number;
}

export type SettingsErrorCode = 'unknown-key' | 'invalid-value' | 'invalid-scope' | 'conflict';

export class SettingsError extends Error {
  constructor(
    readonly code: SettingsErrorCode,
    /** For a conflict: the newer override that was kept. */
    readonly latest?: SettingOverride,
  ) {
    super(code);
  }
}

/** Port for CFG-S01; WEB-006 provides the HTTP adapter from CORE-031. */
export abstract class SettingsApi {
  abstract listKeys(search?: string): Promise<{ module: string; keys: SettingKey[] }[]>;
  abstract get(key: string): Promise<SettingDetail>;
  abstract departments(facilityId: string): Promise<{ id: string; name: string }[]>;
  abstract setOverride(
    key: string,
    change: OverrideChange,
  ): Promise<{ status: 'active' | 'pending'; detail: SettingDetail }>;
}

/** BR-CFG-01: department → facility → tenant → platform default; pending values do not apply. */
export function resolveEffective(setting: SettingDetail, scope: SettingScope): EffectiveSetting {
  const find = (level: OverrideLevel, scopeId: string | null | undefined) =>
    scopeId === undefined
      ? undefined
      : setting.overrides.find(
          (o) => o.level === level && o.scopeId === scopeId && o.value !== null,
        );
  const hit =
    find('department', scope.departmentId) ??
    find('facility', scope.facilityId) ??
    find('tenant', null);
  return hit
    ? { value: hit.value as SettingValue, level: hit.level, scopeName: hit.scopeName }
    : { value: setting.key.defaultValue, level: 'default', scopeName: null };
}

/** Typed validation of editor input (BR-CFG-02, TC-CFG-04). */
export function validateSetting(
  key: SettingKey,
  raw: string,
): { value: SettingValue } | { error: string } {
  const text = raw.trim();
  const inRange = (n: number) => n >= (key.min ?? -Infinity) && n <= (key.max ?? Infinity);
  switch (key.type) {
    case 'number': {
      const n = Number(text);
      return text !== '' && Number.isFinite(n) && inRange(n)
        ? { value: n }
        : { error: `Enter a number from ${key.min} to ${key.max}` };
    }
    case 'boolean':
      return text === 'true' || text === 'false'
        ? { value: text === 'true' }
        : { error: 'Choose Yes or No' };
    case 'enum':
      return key.options?.includes(text)
        ? { value: text }
        : { error: `Choose one of ${key.options?.join(', ')}` };
    case 'duration': {
      const n = Number(text);
      return /^\d+$/.test(text) && inRange(n)
        ? { value: `PT${n}M` }
        : { error: `Enter whole minutes from ${key.min} to ${key.max}` };
    }
  }
}

export function formatSetting(key: SettingKey, value: SettingValue): string {
  if (key.type === 'boolean') return value ? 'Yes' : 'No';
  if (key.type === 'duration') return `${String(value).replace(/^PT(\d+)M$/, '$1')} min`;
  return String(value);
}

/** Editor text for a stored value (duration keys edit whole minutes). */
export const editText = (key: SettingKey, value: SettingValue): string =>
  key.type === 'duration' ? String(value).replace(/^PT(\d+)M$/, '$1') : String(value);

/** Screen text for a failed save; a conflict names the newer value that was kept. */
export function saveErrorText(key: SettingKey, error: unknown): string {
  if (!(error instanceof SettingsError)) return 'The setting could not be saved. Try again.';
  if (error.code === 'conflict') {
    const latest = error.latest?.pendingValue ?? error.latest?.value;
    const shown = latest === null || latest === undefined ? 'removed' : formatSetting(key, latest);
    return `Someone else saved a newer value (${shown}). Your change was not saved.`;
  }
  if (error.code === 'invalid-scope') return 'Choose a facility or department of this tenant.';
  return error.code === 'unknown-key'
    ? 'This setting does not exist.'
    : 'That value is not allowed.';
}
