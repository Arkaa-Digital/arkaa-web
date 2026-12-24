import { describe, expect, it } from 'vitest';
import { checkPermission, InMemoryRoleApi, RoleError } from './roles';

describe('checkPermission (BR-IAM-01, BR-IAM-02)', () => {
  it('accepts catalogue permissions with standard and module-specific actions', async () => {
    const catalogue = await new InMemoryRoleApi().catalogue();
    expect(checkPermission('PAT.PATIENT.CREATE', catalogue)).toBeNull();
    expect(checkPermission('BIL.INVOICE.REFUND', catalogue)).toBeNull();
    expect(checkPermission('OPD.NOTE.SIGN', catalogue)).toBeNull();
  });

  it('rejects malformed, unknown and platform permissions', async () => {
    const catalogue = await new InMemoryRoleApi().catalogue();
    expect(checkPermission('pat.patient.create', catalogue)).toBe('invalid-permission');
    expect(checkPermission('PAT.PATIENT', catalogue)).toBe('invalid-permission');
    expect(checkPermission('PAT.PATIENT.SIGN', catalogue)).toBe('invalid-permission');
    expect(checkPermission('LAB.RESULT.VIEW', catalogue)).toBe('invalid-permission');
    expect(checkPermission('SA.TENANT.VIEW', catalogue)).toBe('platform-permission');
  });

  it('uses the patient codes of the Phase 1 spec and no longer the PAT.REG codes', async () => {
    const catalogue = await new InMemoryRoleApi().catalogue();
    for (const code of [
      'PAT.PATIENT.READ',
      'PAT.PATIENT.CREATE',
      'PAT.PATIENT.EDIT',
      'PAT.PATIENT.IMPORT',
      'PAT.CARD.PRINT',
    ]) {
      expect(checkPermission(code, catalogue)).toBeNull();
    }
    expect(checkPermission('PAT.REG.VIEW', catalogue)).toBe('invalid-permission');
  });

  it('grants no patient permission to the tenant admin template', async () => {
    const admin = await new InMemoryRoleApi().get('TENANT_ADMIN');
    expect(admin.permissions.some((p) => p.startsWith('PAT.'))).toBe(false);
  });

  it('never lists platform permissions in the catalogue', async () => {
    const catalogue = await new InMemoryRoleApi().catalogue();
    expect(catalogue.some((entry) => entry.module === 'SA')).toBe(false);
  });
});

describe('InMemoryRoleApi', () => {
  it('lists default roles as templates with their holders', async () => {
    const api = new InMemoryRoleApi();
    const roles = await api.list();
    expect(roles.every((role) => role.template)).toBe(true);
    const admin = await api.get('TENANT_ADMIN');
    expect(admin.requiresMfa).toBe(true);
    expect(admin.holders.map((h) => h.name)).toEqual(['Test Admin 01']);
  });

  it('clones a role under a new code and name, then edits the copy', async () => {
    const api = new InMemoryRoleApi();
    const copy = await api.clone('FRONT_DESK', { code: 'FRONT_DESK_NIGHT', name: 'Night desk' });
    expect(copy).toMatchObject({ template: false, holders: [], name: 'Night desk' });
    const saved = await api.setPermissions(
      copy.code,
      [...copy.permissions, 'BIL.INVOICE.VIEW'],
      false,
    );
    expect(saved.permissions).toContain('BIL.INVOICE.VIEW');
    expect((await api.get('FRONT_DESK')).permissions).not.toContain('BIL.INVOICE.VIEW');
  });

  it('rejects a bad or duplicate code when cloning', async () => {
    const api = new InMemoryRoleApi();
    await expect(api.clone('DOCTOR', { code: 'doctor 2', name: 'x' })).rejects.toEqual(
      new RoleError('invalid-code'),
    );
    await expect(api.clone('DOCTOR', { code: 'FRONT_DESK', name: 'x' })).rejects.toEqual(
      new RoleError('duplicate-code'),
    );
    await expect(api.clone('NOPE', { code: 'NEW_ROLE', name: 'x' })).rejects.toEqual(
      new RoleError('not-found'),
    );
  });

  it('keeps default roles read-only (BR-IAM-02)', async () => {
    const api = new InMemoryRoleApi();
    await expect(api.setPermissions('DOCTOR', ['PAT.PATIENT.READ'], false)).rejects.toEqual(
      new RoleError('template-read-only'),
    );
  });

  it('rejects platform and unknown permissions on save', async () => {
    const api = new InMemoryRoleApi();
    const copy = await api.clone('DOCTOR', { code: 'DOCTOR_LOCUM', name: 'Locum doctor' });
    await expect(api.setPermissions(copy.code, ['SA.TENANT.VIEW'], false)).rejects.toEqual(
      new RoleError('platform-permission'),
    );
    await expect(api.setPermissions(copy.code, ['OPD.NOTE.FLY'], false)).rejects.toEqual(
      new RoleError('invalid-permission'),
    );
    expect((await api.get(copy.code)).permissions).toEqual(copy.permissions);
  });

  it('keeps MFA on roles that hold admin permissions (BR-IAM-05)', async () => {
    const api = new InMemoryRoleApi();
    const copy = await api.clone('TENANT_ADMIN', { code: 'SITE_ADMIN', name: 'Site admin' });
    expect(copy.requiresMfa).toBe(true);
    await expect(api.setPermissions(copy.code, copy.permissions, false)).rejects.toEqual(
      new RoleError('mfa-required'),
    );
    const withoutAdmin = copy.permissions.filter((p) => !p.startsWith('IAM.'));
    expect((await api.setPermissions(copy.code, withoutAdmin, false)).requiresMfa).toBe(false);
  });

  it('keeps each adapter instance separate', async () => {
    await new InMemoryRoleApi().clone('DOCTOR', { code: 'DOCTOR_2', name: 'Doctor 2' });
    expect(await new InMemoryRoleApi().list()).toHaveLength(3);
  });
});
