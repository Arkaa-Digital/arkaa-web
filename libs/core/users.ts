import { Injectable } from '@angular/core';

/** IAM-S01 user list. */
export type UserStatus = 'INVITED' | 'ACTIVE' | 'DISABLED';

export interface UserSummary {
  id: string;
  name: string;
  login: string;
  email: string;
  status: UserStatus;
  roles: string[];
  /** Facilities the user is assigned to. */
  facilityIds: string[];
  lastLogin: string | null;
}

export interface UserQuery {
  text?: string;
  status?: UserStatus;
  role?: string;
}

export interface Invite {
  name: string;
  email: string;
  facilityId: string;
  role: string;
}

export type UserErrorCode =
  | 'not-found'
  | 'no-name'
  | 'no-role'
  | 'unknown-role'
  | 'no-facility'
  | 'invalid-email'
  | 'duplicate-email'
  | 'duplicate-login';

/** Role codes a tenant administrator can assign (synthetic until CORE-007 lists them). */
export const ROLE_CODES = ['tenant-admin', 'doctor', 'nurse', 'front-office'] as const;

/** Facilities of the synthetic session (MockSessionApi). */
const DEMO_FACILITIES = [
  '0190a000-0000-7000-8000-000000000001',
  '0190a000-0000-7000-8000-000000000002',
];

export class UserError extends Error {
  constructor(readonly code: UserErrorCode) {
    super(code);
  }
}

/** BR-IAM-08: no active role, no sign-in; BR-IAM-04: disabled users cannot sign in. */
export const canSignIn = (user: Pick<UserSummary, 'status' | 'roles'>) =>
  user.status !== 'DISABLED' && user.roles.length > 0;

/** Port for IAM-S01; WEB-005 provides the HTTP adapter from CORE-007. */
export abstract class UserApi {
  abstract search(query: UserQuery): Promise<UserSummary[]>;
  abstract invite(input: Invite): Promise<UserSummary>;
  /** Users are disabled, never deleted (BR-IAM-04). */
  abstract disable(id: string): Promise<UserSummary>;
  abstract enable(id: string): Promise<UserSummary>;
}

const user = (
  n: number,
  login: string,
  name: string,
  roles: string[],
  status: UserStatus = 'ACTIVE',
): UserSummary => ({
  id: `0190b000-0000-7000-8000-00000000000${n}`,
  name,
  login,
  email: `${login}@example.test`,
  status,
  roles,
  facilityIds: DEMO_FACILITIES.slice(0, 1),
  lastLogin: status === 'ACTIVE' ? '2026-12-01T09:00:00Z' : null,
});

/** Synthetic users only. */
@Injectable()
export class InMemoryUserApi extends UserApi {
  private readonly facilities: readonly string[] = DEMO_FACILITIES;

  private readonly users: UserSummary[] = [
    user(1, 'admin.one', 'Admin One', ['tenant-admin']),
    user(2, 'doctor.one', 'Doctor One', ['doctor']),
    user(3, 'nurse.one', 'Nurse One', ['nurse']),
    user(4, 'clerk.old', 'Former Clerk', ['front-office'], 'DISABLED'),
  ];

  async search({ text = '', status, role }: UserQuery) {
    const term = text.trim().toLowerCase();
    return structuredClone(
      this.users.filter(
        (u) =>
          (!term || u.name.toLowerCase().includes(term) || u.login.includes(term)) &&
          (!status || u.status === status) &&
          (!role || u.roles.includes(role)),
      ),
    );
  }

  async invite({ name, email, role, facilityId }: Invite) {
    if (!name.trim()) throw new UserError('no-name');
    if (!role.trim()) throw new UserError('no-role');
    if (!(ROLE_CODES as readonly string[]).includes(role)) throw new UserError('unknown-role');
    if (!this.facilities.includes(facilityId)) throw new UserError('no-facility');
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new UserError('invalid-email');
    if (this.users.some((u) => u.email === address)) throw new UserError('duplicate-email');
    // The login is the email's local part; two addresses with the same local part are refused.
    const login = address.split('@')[0] ?? '';
    if (this.users.some((u) => u.login === login)) throw new UserError('duplicate-login');
    const added: UserSummary = {
      id: crypto.randomUUID(),
      name: name.trim(),
      login,
      email: address,
      status: 'INVITED',
      roles: [role],
      facilityIds: [facilityId],
      lastLogin: null,
    };
    this.users.push(added);
    return structuredClone(added);
  }

  async disable(id: string) {
    this.find(id).status = 'DISABLED';
    return structuredClone(this.find(id));
  }

  async enable(id: string) {
    const target = this.find(id);
    target.status = target.lastLogin ? 'ACTIVE' : 'INVITED';
    return structuredClone(target);
  }

  private find(id: string) {
    const found = this.users.find((u) => u.id === id);
    if (!found) throw new UserError('not-found');
    return found;
  }
}
