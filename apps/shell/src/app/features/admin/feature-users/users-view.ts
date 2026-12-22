import { canSignIn, type UserStatus, type UserSummary } from '@arkaa/core';
import type { FilterChip, StatusTone } from '@arkaa/ui';

/** Readable role names; codes are never shown to users. Unknown codes read as words. */
const ROLE_LABELS: Record<string, string> = {
  'tenant-admin': 'Hospital administrator',
  'super-admin': 'System administrator',
  doctor: 'Doctor',
  nurse: 'Nurse',
  'front-office': 'Front desk',
};

export function roleLabel(code: string): string {
  const known = ROLE_LABELS[code];
  if (known) return known;
  const words = code
    .replace(/[-_.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const STATUS_TEXT: Record<UserStatus, string> = {
  ACTIVE: 'Active',
  INVITED: 'Invited',
  DISABLED: 'Disabled',
};

/** One row of the users table. */
export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  facility: string;
  lastSignIn: string;
  status: string;
  user: UserSummary;
}

/** BR-IAM-08: a user without an active role cannot sign in; the status says so. */
export function userStatus(user: UserSummary): string {
  if (user.status !== 'DISABLED' && !canSignIn(user)) return 'No active role';
  return STATUS_TEXT[user.status];
}

export function userTone(status: string): StatusTone {
  switch (status) {
    case 'Active':
      return 'done';
    case 'Invited':
      return 'waiting';
    case 'No active role':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function userRow(user: UserSummary, facilities: ReadonlyMap<string, string>): UserRow {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.roles.map(roleLabel).join(', ') || 'None',
    facility: user.facilityIds.map((id) => facilities.get(id) ?? 'Other facility').join(', '),
    lastSignIn: user.lastLogin ? user.lastLogin.slice(0, 10) : 'Never',
    status: userStatus(user),
    user,
  };
}

/** Quick status filters with counts over the users loaded for the current search. */
export function statusChips(users: readonly UserSummary[]): FilterChip[] {
  const count = (status: UserStatus) => users.filter((u) => u.status === status).length;
  return [
    { id: '', label: 'All', count: users.length },
    { id: 'ACTIVE', label: 'Active', count: count('ACTIVE') },
    { id: 'INVITED', label: 'Invited', count: count('INVITED') },
    { id: 'DISABLED', label: 'Disabled', count: count('DISABLED') },
  ];
}
