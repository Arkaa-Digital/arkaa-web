import { Injectable } from '@angular/core';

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

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';
const DEPARTMENTS: Record<string, { id: string; name: string }[]> = {
  [MAIN]: [
    { id: '0190a000-0000-7000-8000-0000000000d1', name: 'Billing' },
    { id: '0190a000-0000-7000-8000-0000000000d2', name: 'Pharmacy' },
  ],
  [CITY]: [{ id: '0190a000-0000-7000-8000-0000000000d3', name: 'Billing' }],
};
const SCOPE_NAMES: Record<string, string> = {
  [MAIN]: 'Main Hospital',
  [CITY]: 'City Clinic',
  ...Object.fromEntries(Object.values(DEPARTMENTS).flatMap((d) => d.map((x) => [x.id, x.name]))),
};

const active = (
  level: OverrideLevel,
  scopeId: string | null,
  value: SettingValue,
): SettingOverride => ({
  level,
  scopeId,
  scopeName: scopeId ? SCOPE_NAMES[scopeId] : 'Tenant',
  value,
  pendingValue: null,
  version: 1,
});

/** Synthetic keys and overrides only. */
const key = (
  module: string,
  name: string,
  key: string,
  description: string,
  type: SettingType,
  defaultValue: SettingValue,
  extra: Partial<SettingKey> = {},
): SettingKey => ({
  module,
  name,
  key,
  description,
  type,
  defaultValue,
  requiresApproval: false,
  ...extra,
});

function seed(): SettingDetail[] {
  return [
    {
      key: key(
        'BIL',
        'Discount without approval (%)',
        'cfg:bill.discount.max_percent_without_approval',
        'Highest discount a cashier may give without approval.',
        'number',
        10,
        { min: 0, max: 100 },
      ),
      overrides: [
        active('tenant', null, 8),
        active('facility', CITY, 5),
        active('department', DEPARTMENTS[MAIN][0].id, 3),
      ],
    },
    {
      key: key(
        'BIL',
        'Prices include tax',
        'cfg:bill.tax.inclusive_pricing',
        'Tariff prices already include GST.',
        'boolean',
        false,
        { requiresApproval: true },
      ),
      overrides: [],
    },
    {
      key: key(
        'NUM',
        'Patient number reset',
        'cfg:num.patient.reset',
        'When the patient number series starts again.',
        'enum',
        'YEARLY',
        { options: ['YEARLY', 'NEVER'], requiresApproval: true },
      ),
      overrides: [],
    },
    {
      key: key(
        'PAT',
        'Duplicate patient check',
        'cfg:pat.duplicate_check.mode',
        'Warn or block when a likely duplicate patient is found.',
        'enum',
        'WARN',
        { options: ['WARN', 'BLOCK'] },
      ),
      overrides: [],
    },
    {
      key: key(
        'SHL',
        'Idle sign-out time',
        'cfg:shl.idle_timeout',
        'Minutes without activity before the shell signs the user out.',
        'duration',
        'PT15M',
        { min: 5, max: 120 },
      ),
      overrides: [],
    },
  ];
}

const copy = <T>(value: T): T => structuredClone(value);

@Injectable()
export class InMemorySettingsApi extends SettingsApi {
  private readonly settings = seed();

  async listKeys(search = '') {
    const term = search.trim().toLowerCase();
    const groups = new Map<string, SettingKey[]>();
    for (const { key } of this.settings) {
      if (term && !`${key.key} ${key.name}`.toLowerCase().includes(term)) continue;
      groups.set(key.module, [...(groups.get(key.module) ?? []), copy(key)]);
    }
    return [...groups].map(([module, keys]) => ({ module, keys }));
  }

  async get(key: string) {
    return copy(this.find(key));
  }

  async departments(facilityId: string) {
    return copy(DEPARTMENTS[facilityId] ?? []);
  }

  async setOverride(key: string, change: OverrideChange) {
    const setting = this.find(key);
    const checked = validateSetting(setting.key, editText(setting.key, change.value));
    if ('error' in checked) throw new SettingsError('invalid-value');
    if (!this.validScope(change)) throw new SettingsError('invalid-scope');
    let current = setting.overrides.find(
      (o) => o.level === change.level && o.scopeId === change.scopeId,
    );
    if ((current?.version ?? 0) !== change.expectedVersion) {
      throw new SettingsError('conflict', copy(current));
    }
    if (!current) {
      current = { ...active(change.level, change.scopeId, 0), value: null, version: 0 };
      setting.overrides.push(current);
    }
    const pending = setting.key.requiresApproval;
    if (pending) current.pendingValue = checked.value;
    else current.value = checked.value;
    current.version += 1;
    return { status: pending ? ('pending' as const) : ('active' as const), detail: copy(setting) };
  }

  /** Tenant has no scope; a facility or department id must be one this tenant has. */
  private validScope({ level, scopeId }: OverrideChange): boolean {
    if (level === 'tenant') return scopeId === null;
    if (level === 'facility') return scopeId !== null && scopeId in DEPARTMENTS;
    return Object.values(DEPARTMENTS).some((list) => list.some((d) => d.id === scopeId));
  }

  private find(key: string): SettingDetail {
    const setting = this.settings.find((s) => s.key.key === key);
    if (!setting) throw new SettingsError('unknown-key');
    return setting;
  }
}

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
