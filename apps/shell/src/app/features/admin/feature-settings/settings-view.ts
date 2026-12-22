import {
  editText,
  formatSetting,
  resolveEffective,
  type SettingDetail,
  type SettingKey,
  type SettingScope,
  type SettingValue,
} from '@arkaa/core';

/** Settings groups by module, with readable names (DOC-007 05). Module codes are never shown. */
const GROUPS: Record<string, { label: string; description: string }> = {
  BIL: { label: 'Billing', description: 'Invoices, discounts, tax' },
  NUM: { label: 'Numbering', description: 'Patient, bill and receipt numbers' },
  PAT: { label: 'Patients', description: 'Registration rules and duplicates' },
  SHL: { label: 'Session', description: 'Sign-in timeout and devices' },
};

export interface SettingsGroup {
  module: string;
  label: string;
  description: string;
  keys: SettingKey[];
}

export function settingsGroups(
  groups: readonly { module: string; keys: SettingKey[] }[],
): SettingsGroup[] {
  return groups.map((group) => ({
    ...group,
    ...(GROUPS[group.module] ?? { label: 'Other settings', description: 'Further options' }),
  }));
}

/** A stored option code as words, e.g. YEARLY -> Yearly, WARN_ONLY -> Warn only. */
export function optionLabel(code: string): string {
  const words = code.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Where the value shown at the chosen scope comes from, in plain words. */
export function sourceText(setting: SettingDetail, scope: SettingScope): string {
  const effective = resolveEffective(setting, scope);
  if (effective.level === 'default') return 'Default value';
  if (effective.level === 'tenant') return 'Set for the whole hospital';
  return `Set for ${effective.scopeName}`;
}

/** One editable row of the settings card. */
export interface SettingRow {
  key: SettingKey;
  name: string;
  description: string;
  /** Effective value as editor text at the chosen scope. */
  stored: string;
  meta: string;
  unit: string;
  options: { value: string; label: string }[];
}

export function settingRow(
  setting: SettingDetail,
  scope: SettingScope,
  scopeId: string | null,
  level: string,
): SettingRow {
  const { key } = setting;
  const effective = resolveEffective(setting, scope);
  const pending = setting.overrides.find(
    (o) => o.level === level && o.scopeId === scopeId && o.pendingValue !== null,
  );
  const meta = [
    sourceText(setting, scope),
    pending ? `waiting for approval: ${display(key, pending.pendingValue as SettingValue)}` : '',
    key.requiresApproval ? 'changes need a second approver' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    key,
    name: key.name,
    description: key.description,
    stored: editText(key, effective.value),
    meta,
    unit: key.type === 'duration' ? 'minutes' : '',
    options: (key.options ?? []).map((value) => ({ value, label: optionLabel(value) })),
  };
}

/** A value as users read it (options by name, Yes/No, minutes). */
export function display(key: SettingKey, value: SettingValue): string {
  return key.type === 'enum' ? optionLabel(String(value)) : formatSetting(key, value);
}
