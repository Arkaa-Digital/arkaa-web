import { Injectable } from '@angular/core';
import {
  editText,
  type OverrideChange,
  type OverrideLevel,
  SettingsApi,
  SettingsError,
  type SettingDetail,
  type SettingKey,
  type SettingOverride,
  type SettingType,
  type SettingValue,
  validateSetting,
} from './settings';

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
  scopeName: scopeId ? (SCOPE_NAMES[scopeId] ?? scopeId) : 'Tenant',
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
        active('department', DEPARTMENTS[MAIN]?.[0]?.id ?? null, 3),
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

/** Key definitions shown by CFG-S01; the HTTP adapter reads values for these keys. */
export const SETTING_CATALOG: readonly SettingKey[] = seed().map((setting) => setting.key);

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
    if (level === 'facility') return scopeId !== null && Object.hasOwn(DEPARTMENTS, scopeId);
    return Object.values(DEPARTMENTS).some((list) => list.some((d) => d.id === scopeId));
  }

  private find(key: string): SettingDetail {
    const setting = this.settings.find((s) => s.key.key === key);
    if (!setting) throw new SettingsError('unknown-key');
    return setting;
  }
}
