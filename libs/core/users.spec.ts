import { beforeEach, describe, expect, it } from 'vitest';
import { canSignIn, InMemoryUserApi, UserError } from './users';

describe('InMemoryUserApi (IAM-S01)', () => {
  let api: InMemoryUserApi;

  beforeEach(() => {
    api = new InMemoryUserApi();
  });

  it('searches users by name or login', async () => {
    const found = await api.search({ text: 'nurse' });
    expect(found.map((u) => u.login)).toEqual(['nurse.one']);
  });

  it('filters users by status', async () => {
    const disabled = await api.search({ status: 'DISABLED' });
    expect(disabled.every((u) => u.status === 'DISABLED')).toBe(true);
  });

  it('invites a user with one active role', async () => {
    const user = await api.invite({
      name: 'New Doctor',
      email: 'new.doctor@example.test',
      facilityId: '0190a000-0000-7000-8000-000000000001',
      role: 'doctor',
    });
    expect(user).toMatchObject({ status: 'INVITED', roles: ['doctor'] });
  });

  it('BR-IAM-08: refuses an invite without an active role', async () => {
    await expect(
      api.invite({ name: 'No Role', email: 'no.role@example.test', facilityId: 'x', role: '' }),
    ).rejects.toEqual(new UserError('no-role'));
  });

  it('refuses an invalid or duplicate email', async () => {
    const base = { name: 'Someone', facilityId: 'x', role: 'doctor' };
    await expect(api.invite({ ...base, email: 'bad' })).rejects.toEqual(
      new UserError('invalid-email'),
    );
    await expect(api.invite({ ...base, email: 'admin.one@example.test' })).rejects.toEqual(
      new UserError('duplicate-email'),
    );
  });

  it('BR-IAM-04: disables instead of deleting; the user stays searchable', async () => {
    const [first] = await api.search({ text: 'doctor.one' });
    await api.disable(first.id);
    const found = await api.search({ text: 'doctor.one' });
    expect(found).toHaveLength(1);
    expect(found[0].status).toBe('DISABLED');
    expect((await api.enable(first.id)).status).toBe('ACTIVE');
  });

  it('BR-IAM-08: a user without an active role cannot sign in', () => {
    expect(canSignIn({ status: 'ACTIVE', roles: [] })).toBe(false);
    expect(canSignIn({ status: 'DISABLED', roles: ['doctor'] })).toBe(false);
    expect(canSignIn({ status: 'ACTIVE', roles: ['doctor'] })).toBe(true);
  });

  it('reports an unknown user', async () => {
    await expect(api.disable('missing')).rejects.toEqual(new UserError('not-found'));
  });
});
