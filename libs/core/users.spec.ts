import { beforeEach, describe, expect, it } from 'vitest';
import { accountActions, canSignIn, InMemoryUserApi, UserError } from './users';

const MAIN = '0190a000-0000-7000-8000-000000000001';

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
    expect(user).toMatchObject({ status: 'INVITED', roles: ['doctor'], facilityIds: [MAIN] });
    const [listed] = await api.search({ text: 'new.doctor' });
    expect(listed.facilityIds).toEqual([MAIN]);
  });

  it('refuses an unknown role and leaves the list unchanged', async () => {
    const before = await api.search({});
    await expect(
      api.invite({ name: 'X', email: 'x.role@example.test', facilityId: MAIN, role: 'superuser' }),
    ).rejects.toEqual(new UserError('unknown-role'));
    expect(await api.search({})).toEqual(before);
  });

  it('refuses a facility outside the tenant and leaves the list unchanged', async () => {
    const before = await api.search({});
    await expect(
      api.invite({ name: 'X', email: 'x.fac@example.test', facilityId: 'other', role: 'doctor' }),
    ).rejects.toEqual(new UserError('no-facility'));
    expect(await api.search({})).toEqual(before);
  });

  it('BR-IAM-08: refuses an invite without an active role', async () => {
    await expect(
      api.invite({ name: 'No Role', email: 'no.role@example.test', facilityId: 'x', role: '' }),
    ).rejects.toEqual(new UserError('no-role'));
  });

  it('refuses an invalid or duplicate email', async () => {
    const base = { name: 'Someone', facilityId: MAIN, role: 'doctor' };
    await expect(api.invite({ ...base, email: 'bad' })).rejects.toEqual(
      new UserError('invalid-email'),
    );
    await expect(api.invite({ ...base, email: 'admin.one@example.test' })).rejects.toEqual(
      new UserError('duplicate-email'),
    );
  });

  it('refuses a blank name and a login that is already used', async () => {
    const base = { facilityId: MAIN, role: 'doctor' };
    await expect(
      api.invite({ ...base, name: '  ', email: 'blank.name@example.test' }),
    ).rejects.toEqual(new UserError('no-name'));
    await expect(
      api.invite({ ...base, name: 'Other', email: 'doctor.one@other.test' }),
    ).rejects.toEqual(new UserError('duplicate-login'));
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

  describe('account actions (DOC-007 04c, 04d)', () => {
    const find = async (login: string) => (await api.search({ text: login }))[0]!;

    it('offers one set of actions per status', () => {
      expect(accountActions('ACTIVE')).toEqual(['send-reset', 'disable']);
      expect(accountActions('INVITED')).toEqual(['resend-invitation', 'cancel-invitation']);
      expect(accountActions('LOCKED')).toEqual(['unlock', 'send-reset', 'disable']);
      expect(accountActions('DISABLED')).toEqual(['enable']);
    });

    it('unlocks a locked user, who can then sign in, and records it', async () => {
      const locked = await find('ward.clerk');
      expect(locked.status).toBe('LOCKED');
      expect(canSignIn(locked)).toBe(false);
      const unlocked = await api.unlock(locked.id);
      expect(unlocked.status).toBe('ACTIVE');
      expect(unlocked.lockedAt).toBeUndefined();
      expect(canSignIn(unlocked)).toBe(true);
      expect(api.audit).toEqual([
        { userId: locked.id, action: 'unlock', from: 'LOCKED', to: 'ACTIVE' },
      ]);
    });

    it('sends a reset link without returning anything and records it', async () => {
      const active = await find('doctor.one');
      await expect(api.sendPasswordReset(active.id)).resolves.toBeUndefined();
      expect(api.audit.at(-1)).toMatchObject({
        action: 'send-reset',
        from: 'ACTIVE',
        to: 'ACTIVE',
      });
      expect(JSON.stringify(api.audit)).not.toMatch(/password/i);
    });

    it('cancels an invitation by disabling the user, never deleting them', async () => {
      const invited = await api.invite({
        name: 'Invited One',
        email: 'invited.one@example.test',
        facilityId: MAIN,
        role: 'nurse',
      });
      await api.resendInvitation(invited.id);
      const cancelled = await api.cancelInvitation(invited.id);
      expect(cancelled.status).toBe('DISABLED');
      expect((await find('invited.one')).status).toBe('DISABLED');
    });

    it('refuses an action the status does not allow and changes nothing', async () => {
      const active = await find('doctor.one');
      await expect(api.unlock(active.id)).rejects.toEqual(new UserError('not-allowed'));
      await expect(api.enable(active.id)).rejects.toEqual(new UserError('not-allowed'));
      const disabled = await find('clerk.old');
      await expect(api.sendPasswordReset(disabled.id)).rejects.toEqual(
        new UserError('not-allowed'),
      );
      expect((await find('doctor.one')).status).toBe('ACTIVE');
      expect(api.audit).toEqual([]);
    });
  });
});
