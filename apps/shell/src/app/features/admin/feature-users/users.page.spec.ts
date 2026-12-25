import { Injector, runInInjectionContext, signal } from '@angular/core';
import { InMemoryUserApi, ShellSession, UserError, type UserSummary, UserApi } from '@arkaa/core';
import { Toasts } from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import { UsersStore } from '../data-access';
import { Users } from './users.page';
import { roleLabel, statusChips, userRow, userStatus, userTone } from './users-view';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends Users {
  readonly state = {
    invite: this.invite,
    inviting: this.inviting,
    error: this.error,
    chips: this.chips,
  };
  run = {
    source: (text = '') =>
      this.source({ searchType: 'text', text, filters: {}, cursor: null, sort: null }),
    filter: (status: string) => this.filter(status),
    start: () => this.startInvite(),
    send: () => this.send(),
    act: (action: string, user: UserSummary) => this.act(action, user),
    show: (user: UserSummary) => this.show(user),
    items: () => (this.shown() ? this.items(this.shown()!) : []),
    choose: (action: string) =>
      this.choose(
        this.shown()!,
        this.items(this.shown()!).find((i) => i.action === action)!,
      ),
    confirmed: () => this.confirmed(),
    confirming: () => this.confirming(),
    shown: () => this.shown(),
    canManage: () => this.canManage(),
  };
}

const FACILITIES = [
  { id: '0190a000-0000-7000-8000-000000000001', name: 'Main Hospital' },
  { id: '0190a000-0000-7000-8000-000000000002', name: 'City Clinic' },
];

function screen(
  permissions = ['ADMIN.IDENTITY.READ', 'ADMIN.IDENTITY.MANAGE'],
  api: UserApi = new InMemoryUserApi(),
) {
  const session = {
    permissions: signal(permissions),
    facilities: { available: signal(FACILITIES), current: signal(FACILITIES[0]) },
  } as unknown as ShellSession;
  const toasts = { show: vi.fn() };
  const injector = Injector.create({
    providers: [
      { provide: UserApi, useValue: api },
      { provide: ShellSession, useValue: session },
      { provide: Toasts, useValue: toasts },
      UsersStore,
    ],
  });
  return { s: runInInjectionContext(injector, () => new Screen()), toasts };
}

describe('IAM-S01 users screen (DOC-007 04)', () => {
  it('lists users with readable roles and facilities, and filters by text and status', async () => {
    const { s } = screen();
    const all = await s.run.source();
    expect(all.rows.length).toBeGreaterThan(1);
    expect(all.rows.every((row) => !row.role.includes('-'))).toBe(true);
    expect((await s.run.source('nurse')).rows.map((r) => r.user.login)).toEqual(['nurse.one']);
    await s.run.source();
    s.run.filter('DISABLED');
    expect((await s.run.source()).rows.every((r) => r.status === 'Disabled')).toBe(true);
    expect(s.state.chips()[0]).toMatchObject({ id: '', label: 'All' });
  });

  it('invites a user, with the reason under the field when the server refuses', async () => {
    const { s, toasts } = screen();
    s.run.start();
    expect(s.state.inviting()).toBe(true);
    expect(s.state.invite.value.facilityId).toBe(FACILITIES[0]!.id);
    await s.run.send();
    expect(s.state.invite.controls.name.touched).toBe(true);
    s.state.invite.patchValue({
      name: 'New Doctor',
      email: 'new.doctor@example.test',
      role: 'doctor',
    });
    await s.run.send();
    expect(s.state.inviting()).toBe(false);
    expect(toasts.show).toHaveBeenCalledWith(
      'success',
      'Invitation sent to new.doctor@example.test',
    );
    s.run.start();
    s.state.invite.patchValue({ name: 'Again', email: 'new.doctor@example.test', role: 'doctor' });
    await s.run.send();
    expect(s.state.invite.controls.email.errors).toEqual({
      rule: 'A user with this email already exists',
    });
  });

  it('says when a live account was created without access, and explains live refusals', async () => {
    const api = new InMemoryUserApi();
    vi.spyOn(api, 'invite').mockImplementation(async ({ name, email }) => ({
      id: 'u9',
      name,
      login: 'asha',
      email,
      status: 'ACTIVE',
      roles: [],
      facilityIds: [],
      lastLogin: null,
    }));
    const { s, toasts } = screen(undefined, api);
    s.run.start();
    s.state.invite.patchValue({ name: 'Asha', email: 'asha@example.test', role: 'doctor' });
    await s.run.send();
    expect(toasts.show).toHaveBeenCalledWith(
      'success',
      'Account created and set-password e-mail sent to asha@example.test. Assign a role and facility before Asha can sign in.',
    );
    const [first] = (await s.run.source()).rows;
    vi.spyOn(api, 'disable').mockRejectedValueOnce(new UserError('sessions-not-ended'));
    await s.run.act('disable', first!.user);
    expect(toasts.show).toHaveBeenCalledWith(
      'error',
      expect.stringMatching(/open sessions could not be ended/),
    );
  });

  it('disables and enables from the row menu and skips a change that is already made', async () => {
    const { s, toasts } = screen();
    const [first] = (await s.run.source()).rows;
    await s.run.act('enable', first!.user);
    expect(toasts.show).toHaveBeenCalledWith('info', expect.stringContaining('already enabled'));
    await s.run.act('disable', first!.user);
    expect(toasts.show).toHaveBeenCalledWith('success', `${first!.name} disabled`);
    const disabled = { ...first!.user, status: 'DISABLED' as const };
    await s.run.act('disable', disabled);
    expect(toasts.show).toHaveBeenCalledWith('info', expect.stringContaining('already disabled'));
    await s.run.act('enable', disabled);
    expect(toasts.show).toHaveBeenCalledWith('success', `${first!.name} enabled`);
  });
});

describe('user rows', () => {
  const user: UserSummary = {
    id: 'u1',
    name: 'Asha Rao',
    login: 'asha',
    email: 'asha@example.test',
    status: 'ACTIVE',
    roles: ['front-office', 'lab-tech'],
    facilityIds: ['f1', 'f9'],
    lastLogin: '2026-12-01T09:00:00Z',
  };

  it('reads live role codes by name and says when a sign-in time is not recorded', () => {
    expect(roleLabel('TENANT_ADMIN')).toBe('Hospital administrator');
    const row = userRow(
      {
        id: 'u1',
        name: 'Kavya',
        login: 'kavya',
        email: 'kavya@example.test',
        status: 'ACTIVE',
        roles: ['FRONT_OFFICE'],
        facilityIds: [],
        lastLogin: undefined,
      },
      new Map(),
    );
    expect(row.lastSignIn).toBe('Not recorded');
    expect(row.role).toBe('Front desk');
  });

  it('reads roles and facilities by name, never by code', () => {
    const row = userRow(user, new Map([['f1', 'Main Hospital']]));
    expect(row.role).toBe('Front desk, Lab tech');
    expect(row.facility).toBe('Main Hospital, Other facility');
    expect(row.lastSignIn).toBe('2026-12-01');
    expect(userRow({ ...user, lastLogin: null, roles: [] }, new Map()).lastSignIn).toBe('Never');
    expect(roleLabel('tenant-admin')).toBe('Hospital administrator');
  });

  it('says when a user cannot sign in and picks the status tone', () => {
    expect(userStatus(user)).toBe('Active');
    expect(userStatus({ ...user, roles: [] })).toBe('No active role');
    expect(userStatus({ ...user, status: 'DISABLED', roles: [] })).toBe('Disabled');
    expect(userStatus({ ...user, status: 'INVITED' })).toBe('Invited');
    expect(['Active', 'Invited', 'No active role', 'Disabled'].map(userTone)).toEqual([
      'done',
      'waiting',
      'danger',
      'neutral',
    ]);
  });

  it('counts users per status for the chips', () => {
    expect(
      statusChips([user, { ...user, id: 'u2', status: 'INVITED' }]).map((c) => c.count),
    ).toEqual([2, 1, 1, 0, 0]);
  });

  describe('user drawer account actions (DOC-007 04c, 04d)', () => {
    const open = async (s: Screen, login: string) => {
      const { rows } = await s.run.source(login);
      s.run.show(rows[0]!.user);
    };
    const flush = () => new Promise((r) => setTimeout(r));

    it('shows the actions of a locked user and unlocks without asking', async () => {
      const { s, toasts } = screen();
      await open(s, 'ward.clerk');
      expect(userStatus(s.run.shown()!)).toBe('Locked');
      expect(s.run.items().map((i) => i.button)).toEqual([
        'Unlock',
        'Send reset link',
        'Disable user',
      ]);
      s.run.choose('unlock');
      await flush();
      expect(s.run.shown()?.status).toBe('ACTIVE');
      expect(toasts.show).toHaveBeenCalledWith('success', 'Ward Clerk unlocked');
    });

    it('sends a reset link and says where, never showing a password', async () => {
      const { s, toasts } = screen();
      await open(s, 'doctor.one');
      s.run.choose('send-reset');
      await flush();
      expect(toasts.show).toHaveBeenCalledWith(
        'success',
        'Password reset link sent to doctor.one@example.test',
      );
      expect(JSON.stringify(toasts.show.mock.calls)).not.toMatch(/password:/i);
    });

    it('asks before disabling and does nothing until confirmed', async () => {
      const { s, toasts } = screen();
      await open(s, 'doctor.one');
      s.run.choose('disable');
      expect(s.run.confirming()?.text.title).toBe('Disable Doctor One?');
      expect(s.run.shown()?.status).toBe('ACTIVE');
      await s.run.confirmed();
      expect(s.run.shown()?.status).toBe('DISABLED');
      expect(toasts.show).toHaveBeenCalledWith('success', 'Doctor One disabled');
      expect(s.run.items().map((i) => i.button)).toEqual(['Enable user']);
    });

    it('offers resend and cancel for an invited user; cancelling keeps the user disabled', async () => {
      const { s } = screen();
      s.run.start();
      s.state.invite.setValue({
        name: 'Invited Two',
        email: 'invited.two@example.test',
        role: 'nurse',
        facilityId: FACILITIES[0]!.id,
      });
      await s.run.send();
      await open(s, 'invited.two');
      expect(s.run.items().map((i) => i.action)).toEqual([
        'resend-invitation',
        'cancel-invitation',
      ]);
      s.run.choose('cancel-invitation');
      await s.run.confirmed();
      expect(s.run.shown()?.status).toBe('DISABLED');
    });

    it('is read-only without the identity management permission', async () => {
      const { s, toasts } = screen(['ADMIN.IDENTITY.READ']);
      await open(s, 'ward.clerk');
      expect(s.run.canManage()).toBe(false);
      s.run.choose('unlock');
      await flush();
      expect(s.run.shown()?.status).toBe('LOCKED');
      expect(toasts.show).not.toHaveBeenCalled();
    });
  });
});
