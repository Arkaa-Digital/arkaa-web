import { describe, expect, it } from 'vitest';
import {
  editText,
  formatSetting,
  resolveEffective,
  saveErrorText,
  type SettingDetail,
  type SettingKey,
  type SettingOverride,
  SettingsError,
  validateSetting,
} from './settings';

const FACILITY = 'facility-1';
const DEPARTMENT = 'department-1';
const percent: SettingKey = {
  key: 'cfg:test.percent',
  name: 'Test percent',
  module: 'BIL',
  description: 'Synthetic number key.',
  type: 'number',
  defaultValue: 10,
  min: 0,
  max: 100,
  requiresApproval: false,
};
const override = (
  level: SettingOverride['level'],
  scopeId: string | null,
  value: number | null,
  pendingValue: number | null = null,
): SettingOverride => ({
  level,
  scopeId,
  scopeName: scopeId ?? 'Tenant',
  value,
  pendingValue,
  version: 1,
});
const setting: SettingDetail = {
  key: percent,
  overrides: [
    override('tenant', null, 8),
    override('facility', FACILITY, 5),
    override('department', DEPARTMENT, 3),
  ],
};

describe('resolveEffective (BR-CFG-01)', () => {
  it('uses department, then facility, then tenant, then the default', () => {
    expect(resolveEffective(setting, { facilityId: FACILITY, departmentId: DEPARTMENT })).toEqual({
      value: 3,
      level: 'department',
      scopeName: DEPARTMENT,
    });
    expect(resolveEffective(setting, { facilityId: FACILITY })).toMatchObject({ value: 5 });
    expect(resolveEffective(setting, { facilityId: 'other' })).toMatchObject({ value: 8 });
    expect(resolveEffective({ ...setting, overrides: [] }, {})).toEqual({
      value: 10,
      level: 'default',
      scopeName: null,
    });
  });

  it('ignores values that are still pending approval', () => {
    const pending = { key: percent, overrides: [override('tenant', null, null, 50)] };
    expect(resolveEffective(pending, {}).value).toBe(10);
  });
});

describe('validateSetting', () => {
  it('rejects a number outside its range (TC-CFG-04)', () => {
    expect(validateSetting(percent, '150')).toEqual({ error: 'Enter a number from 0 to 100' });
    expect(validateSetting(percent, 'ten')).toEqual({ error: 'Enter a number from 0 to 100' });
    expect(validateSetting(percent, '')).toEqual({ error: 'Enter a number from 0 to 100' });
    expect(validateSetting(percent, '7.5')).toEqual({ value: 7.5 });
  });

  it('checks booleans, enum options and durations', () => {
    const flag: SettingKey = { ...percent, type: 'boolean', defaultValue: false };
    expect(validateSetting(flag, 'true')).toEqual({ value: true });
    expect(validateSetting(flag, 'yes')).toEqual({ error: 'Choose Yes or No' });
    const mode: SettingKey = { ...percent, type: 'enum', options: ['WARN', 'BLOCK'] };
    expect(validateSetting(mode, 'BLOCK')).toEqual({ value: 'BLOCK' });
    expect(validateSetting(mode, 'IGNORE')).toEqual({ error: 'Choose one of WARN, BLOCK' });
    const idle: SettingKey = {
      ...percent,
      type: 'duration',
      defaultValue: 'PT15M',
      min: 5,
      max: 120,
    };
    expect(validateSetting(idle, '30')).toEqual({ value: 'PT30M' });
    expect(validateSetting(idle, '2')).toEqual({ error: 'Enter whole minutes from 5 to 120' });
    expect(validateSetting(idle, '12.5')).toEqual({ error: 'Enter whole minutes from 5 to 120' });
    expect(formatSetting(idle, 'PT90M')).toBe('90 min');
    expect(editText(idle, 'PT90M')).toBe('90');
    expect(formatSetting(flag, false)).toBe('No');
  });
});

describe('saveErrorText', () => {
  it('names the newer value on a conflict', () => {
    const latest = { ...override('facility', FACILITY, 4), version: 2 };
    expect(saveErrorText(percent, new SettingsError('conflict', latest))).toBe(
      'Someone else saved a newer value (4). Your change was not saved.',
    );
  });

  it('explains other failures', () => {
    expect(saveErrorText(percent, new SettingsError('invalid-value'))).toBe(
      'That value is not allowed.',
    );
    expect(saveErrorText(percent, new SettingsError('invalid-scope'))).toBe(
      'Choose a facility or department of this tenant.',
    );
    expect(saveErrorText(percent, new SettingsError('unknown-key'))).toBe(
      'This setting does not exist.',
    );
    expect(saveErrorText(percent, new Error('offline'))).toBe(
      'The setting could not be saved. Try again.',
    );
  });
});
