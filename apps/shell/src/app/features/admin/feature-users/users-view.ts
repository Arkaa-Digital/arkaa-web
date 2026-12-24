import {
  type AccountAction,
  accountActions,
  canSignIn,
  type UserStatus,
  type UserSummary,
} from '@arkaa/core';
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
  // The live service names roles in upper case with underscores (TENANT_ADMIN).
  const known = ROLE_LABELS[code] ?? ROLE_LABELS[code.toLowerCase().replaceAll('_', '-')];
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
  LOCKED: 'Locked',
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
  if ((user.status === 'ACTIVE' || user.status === 'INVITED') && !canSignIn(user))
    return 'No active role';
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
    lastSignIn:
      user.lastLogin === undefined
        ? 'Not recorded'
        : user.lastLogin
          ? user.lastLogin.slice(0, 10)
          : 'Never',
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
    { id: 'LOCKED', label: 'Locked', count: count('LOCKED') },
    { id: 'DISABLED', label: 'Disabled', count: count('DISABLED') },
  ];
}

/** One account action in the user drawer (DOC-007 04c): plain words, never a code. */
export interface AccountItem {
  action: AccountAction;
  title: string;
  text: string;
  button: string;
  /** Ends sign-in or an invitation: shown in the error colour and confirmed first (04d). */
  danger: boolean;
  /** Asks for confirmation before it runs. */
  confirm: boolean;
}

const firstName = (user: UserSummary) => user.name.split(' ')[0] ?? user.name;

export function accountItems(user: UserSummary): AccountItem[] {
  const item = (
    action: AccountAction,
    title: string,
    text: string,
    button: string,
    danger = false,
    confirm = danger,
  ): AccountItem => ({ action, title, text, button, danger, confirm });
  const all: Record<AccountAction, AccountItem> = {
    unlock: item(
      'unlock',
      'Unlock',
      `${firstName(user)} can sign in again with the current password.`,
      'Unlock',
    ),
    'send-reset': item(
      'send-reset',
      'Send password reset',
      'Emails a link to the work email. No password is shown or sent from this screen.',
      'Send reset link',
    ),
    disable: item(
      'disable',
      'Disable',
      'Stops every way of signing in. Records and history are kept.',
      'Disable user',
      true,
    ),
    enable: item(
      'enable',
      'Enable',
      `${firstName(user)} can sign in again with the roles and facilities already assigned.`,
      'Enable user',
      false,
      true,
    ),
    'resend-invitation': item(
      'resend-invitation',
      'Resend invitation',
      'Sends the invitation link to the work email again.',
      'Resend invitation',
    ),
    'cancel-invitation': item(
      'cancel-invitation',
      'Cancel invitation',
      'The invitation link stops working. The user is kept as disabled.',
      'Cancel invitation',
      true,
    ),
  };
  return accountActions(user.status).map((action) => all[action]);
}

/** The confirmation for an action that ends or restores sign-in (04d). */
export function confirmation(action: AccountAction, user: UserSummary) {
  switch (action) {
    case 'disable':
      return {
        title: `Disable ${user.name}?`,
        message:
          'This user can no longer sign in. Records and history are kept, and you can enable the user again later.',
        confirmLabel: 'Disable user',
      };
    case 'cancel-invitation':
      return {
        title: `Cancel the invitation to ${user.name}?`,
        message: 'The invitation link stops working. The user is kept as disabled.',
        confirmLabel: 'Cancel invitation',
      };
    default:
      return {
        title: `Enable ${user.name}?`,
        message: 'This user can sign in again with the roles and facilities already assigned.',
        confirmLabel: 'Enable user',
      };
  }
}

/** The lock notice in the drawer, with the local date and time. */
export function lockNotice(user: UserSummary): string | null {
  if (user.status !== 'LOCKED') return null;
  if (!user.lockedAt) return 'Locked after repeated failed sign-in attempts.';
  const when = new Date(user.lockedAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Locked after repeated failed sign-in attempts on ${when}.`;
}
