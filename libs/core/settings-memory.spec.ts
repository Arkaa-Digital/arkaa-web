import { describe, expect, it } from 'vitest';
import { resolveEffective, saveErrorText, type SettingDetail, SettingsError } from './settings';
import { InMemorySettingsApi } from './settings-memory';

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';
const DISCOUNT = 'cfg:bill.discount.max_percent_without_approval';

async function detail(key = DISCOUNT): Promise<SettingDetail> {
  return new InMemorySettingsApi().get(key);
}

describe('InMemorySettingsApi.listKeys', () => {
  it('groups keys by module', async () => {
    const groups = await new InMemorySettingsApi().listKeys();
    expect(groups.map((group) => group.module)).toEqual(['BIL', 'NUM', 'PAT', 'SHL']);
  });

  it('searches by key or name, case-insensitive', async () => {
    const api = new InMemorySettingsApi();
    const byName = await api.listKeys('IDLE');
    expect(byName.flatMap((g) => g.keys.map((k) => k.key))).toEqual(['cfg:shl.idle_timeout']);
    const byKey = await api.listKeys('bill.discount');
    expect(byKey.flatMap((g) => g.keys.map((k) => k.key))).toEqual([DISCOUNT]);
    expect(await api.listKeys('no such setting')).toEqual([]);
  });

  it('rejects an unknown key (BR-CFG-02)', async () => {
    await expect(new InMemorySettingsApi().get('cfg:unknown')).rejects.toEqual(
      new SettingsError('unknown-key'),
    );
  });
});

describe('resolveEffective (BR-CFG-01)', () => {
  it('department wins over facility, facility over tenant, tenant over default', async () => {
    const setting = await detail();
    const api = new InMemorySettingsApi();
    const [billing] = await api.departments(MAIN);
    expect(resolveEffective(setting, { facilityId: CITY })).toEqual({
      value: 5,
      level: 'facility',
      scopeName: 'City Clinic',
    });
    expect(resolveEffective(setting, { facilityId: MAIN })).toMatchObject({
      value: 8,
      level: 'tenant',
    });
    expect(resolveEffective(setting, { facilityId: MAIN, departmentId: billing.id })).toEqual({
      value: 3,
      level: 'department',
      scopeName: 'Billing',
    });
    expect(resolveEffective({ ...setting, overrides: [] }, {})).toEqual({
      value: 10,
      level: 'default',
      scopeName: null,
    });
  });

  it('ignores pending values that are not yet approved', async () => {
    const api = new InMemorySettingsApi();
    await api.setOverride('cfg:bill.tax.inclusive_pricing', {
      level: 'tenant',
      scopeId: null,
      value: true,
      expectedVersion: 0,
    });
    const setting = await api.get('cfg:bill.tax.inclusive_pricing');
    expect(resolveEffective(setting, {}).value).toBe(false);
  });
});

describe('InMemorySettingsApi.setOverride', () => {
  it('saves a facility override that becomes effective at once', async () => {
    const api = new InMemorySettingsApi();
    const result = await api.setOverride(DISCOUNT, {
      level: 'facility',
      scopeId: MAIN,
      value: 6,
      expectedVersion: 0,
    });
    expect(result.status).toBe('active');
    expect(resolveEffective(result.detail, { facilityId: MAIN })).toMatchObject({
      value: 6,
      level: 'facility',
      scopeName: 'Main Hospital',
    });
  });

  it('rejects an out-of-range value even when the screen is bypassed', async () => {
    const api = new InMemorySettingsApi();
    await expect(
      api.setOverride(DISCOUNT, { level: 'tenant', scopeId: null, value: 150, expectedVersion: 1 }),
    ).rejects.toEqual(new SettingsError('invalid-value'));
    expect(resolveEffective(await api.get(DISCOUNT), {}).value).toBe(8);
  });

  it('rejects a level and scope that do not belong together', async () => {
    const api = new InMemorySettingsApi();
    const before = await api.get(DISCOUNT);
    const [billing] = await api.departments(MAIN);
    const bad = [
      { level: 'tenant' as const, scopeId: MAIN },
      { level: 'facility' as const, scopeId: null },
      { level: 'facility' as const, scopeId: billing.id },
      { level: 'facility' as const, scopeId: 'unknown-facility' },
      { level: 'facility' as const, scopeId: 'toString' },
      { level: 'facility' as const, scopeId: 'constructor' },
      { level: 'department' as const, scopeId: CITY },
    ];
    for (const scope of bad) {
      await expect(
        api.setOverride(DISCOUNT, { ...scope, value: 4, expectedVersion: 0 }),
      ).rejects.toEqual(new SettingsError('invalid-scope'));
    }
    expect(await api.get(DISCOUNT)).toEqual(before);
    expect(saveErrorText(before.key, new SettingsError('invalid-scope'))).toBe(
      'Choose a facility or department of this tenant.',
    );
  });

  it('saves keys that need a second approver as pending, not active', async () => {
    const api = new InMemorySettingsApi();
    const result = await api.setOverride('cfg:num.patient.reset', {
      level: 'tenant',
      scopeId: null,
      value: 'NEVER',
      expectedVersion: 0,
    });
    expect(result.status).toBe('pending');
    const tenant = result.detail.overrides.find((o) => o.level === 'tenant');
    expect(tenant).toMatchObject({ value: null, pendingValue: 'NEVER' });
    expect(resolveEffective(result.detail, {}).value).toBe('YEARLY');
  });

  it('refuses a stale save with the newer value and keeps that value', async () => {
    const first = new InMemorySettingsApi();
    await first.setOverride(DISCOUNT, {
      level: 'facility',
      scopeId: CITY,
      value: 4,
      expectedVersion: 1,
    });
    const stale = first.setOverride(DISCOUNT, {
      level: 'facility',
      scopeId: CITY,
      value: 9,
      expectedVersion: 1,
    });
    await expect(stale).rejects.toMatchObject({
      code: 'conflict',
      latest: { value: 4, version: 2 },
    });
    expect(resolveEffective(await first.get(DISCOUNT), { facilityId: CITY }).value).toBe(4);
  });

  it('keeps each adapter instance separate', async () => {
    const one = new InMemorySettingsApi();
    await one.setOverride(DISCOUNT, {
      level: 'tenant',
      scopeId: null,
      value: 1,
      expectedVersion: 1,
    });
    expect(resolveEffective(await new InMemorySettingsApi().get(DISCOUNT), {}).value).toBe(8);
  });
});
