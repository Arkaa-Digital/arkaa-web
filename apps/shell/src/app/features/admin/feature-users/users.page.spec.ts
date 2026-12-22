import { Injector, runInInjectionContext, signal } from '@angular/core';
import { InMemoryUserApi, ShellSession, type UserSummary, UserApi } from '@arkaa/core';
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
  };
}

const FACILITIES = [
  { id: '0190a000-0000-7000-8000-000000000001', name: 'Main Hospital' },
  { id: '0190a000-0000-7000-8000-000000000002', name: 'City Clinic' },
];

function screen() {
  const session = {
    facilities: { available: signal(FACILITIES), current: signal(FACILITIES[0]) },
  } as unknown as ShellSession;
  const toasts = { show: vi.fn() };
  const injector = Injector.create({
    providers: [
      { provide: UserApi, useValue: new InMemoryUserApi() },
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
    ).toEqual([2, 1, 1, 0]);
  });
});
