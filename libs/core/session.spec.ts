import { describe, expect, it } from 'vitest';
import { readClaims } from './session';

describe('readClaims', () => {
  it('reads user, tenant and realm roles from the access token payload', () => {
    expect(
      readClaims({
        sub: 'user-1',
        preferred_username: 'doctor',
        tenant_id: '00000000-0000-4000-8000-000000000001',
        realm_access: { roles: ['doctor', 'offline_access'] },
      }),
    ).toEqual({
      userId: 'user-1',
      username: 'doctor',
      tenantId: '00000000-0000-4000-8000-000000000001',
      roles: ['doctor', 'offline_access'],
    });
  });

  it('reads the signed facility and department scope when the token carries them', () => {
    expect(
      readClaims({ sub: 'user-1', tenant_id: 't-1', department_id: 'd-1', facility_id: 'f-1' }),
    ).toMatchObject({ departmentId: 'd-1', facilityId: 'f-1' });
    expect(readClaims({ sub: 'user-1', tenant_id: 't-1' })).not.toHaveProperty('departmentId');
  });

  it('rejects a token without a tenant', () => {
    expect(() => readClaims({ sub: 'user-1', realm_access: { roles: [] } })).toThrow(/tenant/);
  });
});
