import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  type AccountAction,
  ROLE_CODES,
  ShellSession,
  UserError,
  type UserErrorCode,
  type UserSummary,
} from '@arkaa/core';
import {
  Button,
  type Column,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  FieldInput,
  FilterChips,
  Icon,
  type MenuItem,
  PageHeader,
  StatusChip,
  type TableQuery,
  Toasts,
} from '@arkaa/ui';
import { UsersStore } from '../data-access';
import {
  type AccountItem,
  accountItems,
  confirmation,
  lockNotice,
  roleLabel,
  statusChips,
  type UserRow,
  userRow,
  userStatus,
  userTone,
} from './users-view';

/** Changes an account (CORE-035); without it the drawer is read-only. */
const IDENTITY_MANAGE = 'ADMIN.IDENTITY.MANAGE';

/** What the toast says after each account action; never a password or a link. */
const DONE: Record<AccountAction, (user: UserSummary) => string> = {
  unlock: (u) => `${u.name} unlocked`,
  'send-reset': (u) => `Password reset link sent to ${u.email}`,
  disable: (u) => `${u.name} disabled`,
  enable: (u) => `${u.name} enabled`,
  'resend-invitation': (u) => `Invitation sent again to ${u.email}`,
  'cancel-invitation': (u) => `Invitation to ${u.name} cancelled`,
};

const ERRORS: Record<UserErrorCode, string> = {
  'not-found': 'This user no longer exists',
  'no-role': 'Choose a role: a user without an active role cannot sign in',
  'unknown-role': 'Choose a role from the list',
  'no-facility': 'Choose a facility for this user',
  'invalid-email': 'Enter a valid email address',
  'duplicate-email': 'A user with this email already exists',
  'duplicate-login': 'A user with this sign-in name already exists',
  'no-name': 'Enter a name',
  'not-allowed': 'This action is not available for the user right now',
  unavailable: 'The sign-in service could not be reached. Nothing was changed; try again.',
  'narrow-search': 'Too many users to filter by this status; narrow the search text',
  'self-disable': 'You cannot disable your own account',
  'sessions-not-ended':
    'The account is disabled, but its open sessions could not be ended. Disable it again to end them.',
  'created-incomplete':
    'The account was created but its setup did not finish; it is left disabled. Enable it and send a password reset.',
};

/** The form field that an invite error belongs to. */
const ERROR_FIELD: Partial<Record<UserErrorCode, 'name' | 'email' | 'role' | 'facilityId'>> = {
  'no-name': 'name',
  'invalid-email': 'email',
  'duplicate-email': 'email',
  'no-role': 'role',
  'unknown-role': 'role',
  'no-facility': 'facilityId',
};

/**
 * IAM-S01 users per DOC-007 04, 04b, 04c and 04d: search, status chips, invite, and the user drawer
 * with the account actions of the user's status (ADMIN.IDENTITY.MANAGE only).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-users',
  imports: [
    Button,
    ConfirmDialog,
    DataTable,
    Drawer,
    Field,
    FieldInput,
    FilterChips,
    Icon,
    PageHeader,
    ReactiveFormsModule,
    StatusChip,
  ],
  template: `
    <arkaa-page-header
      title="Users and roles"
      description="People who can sign in, what they can do and where."
    >
      <button actions arkaaButton type="button" (click)="startInvite()">
        <arkaa-icon name="add" [size]="18" />Invite user
      </button>
    </arkaa-page-header>
    <section class="rounded-card border border-border bg-surface">
      <div class="border-b border-border px-4 py-3">
        <arkaa-filter-chips
          label="Status"
          [chips]="chips()"
          [selected]="status()"
          (selectedChange)="filter($event)"
        />
      </div>
      <arkaa-data-table
        label="Users"
        [columns]="columns"
        [source]="source"
        [rowKey]="rowKey"
        [rowLabel]="rowName"
        [searchTypes]="searchTypes"
        [rowActions]="canManage() ? rowActions : viewActions"
        maxHeight="none"
        (rowAction)="act($event.action, $event.row.user)"
        (open)="show($event.user)"
      />
    </section>

    <arkaa-drawer [title]="shown()?.name ?? 'User'" [(open)]="showing">
      @if (shown(); as user) {
        <dl class="m-0 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-body">
          <dt class="text-text-muted">Work email</dt>
          <dd class="m-0">{{ user.email }}</dd>
          <dt class="text-text-muted">Role</dt>
          <dd class="m-0">{{ shownRow()?.role }}</dd>
          <dt class="text-text-muted">Facility</dt>
          <dd class="m-0">{{ shownRow()?.facility }}</dd>
          <dt class="text-text-muted">Status</dt>
          <dd class="m-0">
            <arkaa-status-chip [tone]="shownTone()">{{ shownStatus() }}</arkaa-status-chip>
          </dd>
        </dl>
        @if (shownLock(); as notice) {
          <p
            role="status"
            class="mt-4 mb-0 flex gap-2 rounded-card bg-flag-clinical px-4 py-3 text-body text-error"
          >
            <arkaa-icon name="lock" [size]="18" />{{ notice }}
          </p>
        }
        @if (canManage()) {
          <h3 class="mt-6 mb-2 text-section font-semibold">Account</h3>
          <ul class="m-0 list-none p-0" aria-label="Account actions">
            @for (item of shownItems(); track item.action) {
              <li class="flex items-center gap-4 border-b border-border py-4">
                <div class="flex-1">
                  <p class="m-0 font-semibold">{{ item.title }}</p>
                  <p class="m-0 text-caption text-text-muted">{{ item.text }}</p>
                </div>
                <button
                  arkaaButton
                  [variant]="item.danger ? 'danger-outline' : 'secondary'"
                  type="button"
                  (click)="choose(user, item)"
                >
                  {{ item.button }}
                </button>
              </li>
            }
          </ul>
          <p class="mt-4 mb-0 text-caption text-text-muted">
            Password actions apply to staff who sign in with a password. Every action is recorded in
            the audit log.
          </p>
        } @else {
          <p class="mt-6 mb-0 text-caption text-text-muted">
            You can view this account. Changing it needs the identity management permission.
          </p>
        }
      }
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="showing.set(false)"
      >
        Close
      </button>
    </arkaa-drawer>

    <arkaa-confirm-dialog
      [title]="confirming()?.text?.title ?? ''"
      [message]="confirming()?.text?.message ?? ''"
      [confirmLabel]="confirming()?.text?.confirmLabel ?? 'Confirm'"
      [destructive]="confirming()?.item?.danger ?? false"
      [(open)]="confirmOpen"
      (confirmed)="confirmed()"
    />

    <arkaa-drawer title="Invite user" [(open)]="inviting">
      <form id="invite" class="grid gap-3.5" [formGroup]="invite" (ngSubmit)="send()">
        <arkaa-field label="Full name" [required]="true">
          <input arkaaInput formControlName="name" autocomplete="off" />
        </arkaa-field>
        <arkaa-field
          label="Work email"
          [required]="true"
          hint="An invitation link is sent to this address"
        >
          <input arkaaInput type="email" formControlName="email" autocomplete="off" />
        </arkaa-field>
        <arkaa-field label="Role" [required]="true" [messages]="{ required: 'Choose a role' }">
          <select arkaaInput formControlName="role">
            <option value="">Choose a role</option>
            @for (r of roles; track r.code) {
              <option [value]="r.code">{{ r.label }}</option>
            }
          </select>
        </arkaa-field>
        <arkaa-field label="Facility" [required]="true">
          <select arkaaInput formControlName="facilityId">
            @for (f of session.facilities.available(); track f.id) {
              <option [value]="f.id">{{ f.name }}</option>
            }
          </select>
        </arkaa-field>
        @if (error()) {
          <p role="alert" class="m-0 text-caption text-error">{{ error() }}</p>
        }
      </form>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="inviting.set(false)"
      >
        Cancel
      </button>
      <button drawer-actions arkaaButton type="submit" form="invite">Send invitation</button>
    </arkaa-drawer>
  `,
})
export class Users {
  private readonly store = inject(UsersStore);
  private readonly toasts = inject(Toasts);
  protected readonly session = inject(ShellSession);
  private readonly table = viewChild(DataTable);
  private readonly fb = new FormBuilder().nonNullable;

  protected readonly roles = ROLE_CODES.map((code) => ({ code, label: roleLabel(code) }));
  protected readonly users = this.store.entities;
  protected readonly status = signal('');
  protected readonly canManage = computed(() =>
    this.session.permissions().includes(IDENTITY_MANAGE),
  );
  protected readonly showing = signal(false);
  private readonly shownId = signal<string | null>(null);
  /** The user in the drawer, kept current as the list refreshes. */
  protected readonly shown = computed(
    () => this.users().find((u) => u.id === this.shownId()) ?? null,
  );
  protected readonly shownRow = computed(() => {
    const user = this.shown();
    const facilities = new Map(this.session.facilities.available().map((f) => [f.id, f.name]));
    return user ? userRow(user, facilities) : null;
  });
  protected readonly confirming = signal<{
    user: UserSummary;
    item: AccountItem;
    text: ReturnType<typeof confirmation>;
  } | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly items = accountItems;
  protected readonly shownStatus = computed(() => {
    const user = this.shown();
    return user ? userStatus(user) : '';
  });
  protected readonly shownTone = computed(() => userTone(this.shownStatus()));
  protected readonly shownLock = computed(() => {
    const user = this.shown();
    return user ? lockNotice(user) : null;
  });
  protected readonly shownItems = computed(() => {
    const user = this.shown();
    return user ? accountItems(user) : [];
  });
  protected readonly inviting = signal(false);
  protected readonly error = signal('');
  protected readonly chips = computed(() => statusChips(this.users()));
  protected readonly invite = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['', Validators.required],
    facilityId: ['', Validators.required],
  });

  protected readonly columns: Column<UserRow>[] = [
    { key: 'name', header: 'Name' },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role' },
    { key: 'facility', header: 'Facility' },
    { key: 'lastSignIn', header: 'Last sign-in' },
    { key: 'status', header: 'Status', tone: (value) => userTone(String(value)) },
  ];
  protected readonly searchTypes = [{ code: 'text', label: 'Name or email' }];
  protected readonly viewActions: MenuItem[] = [{ id: 'open', label: 'View account' }];
  protected readonly rowActions: MenuItem[] = [
    ...this.viewActions,
    { id: 'enable', label: 'Enable' },
    { id: 'disable', label: 'Disable', danger: true },
  ];
  protected readonly rowKey = (row: UserRow) => row.id;
  protected readonly rowName = (row: UserRow) => row.name;
  protected readonly source = async ({ text }: TableQuery) => {
    await this.store.search({ text });
    return { rows: this.rows(), nextCursor: null };
  };

  /** Users of the current search with the chosen status, as table rows. */
  protected rows(): UserRow[] {
    const facilities = new Map(this.session.facilities.available().map((f) => [f.id, f.name]));
    const status = this.status();
    return this.users()
      .filter((user) => !status || user.status === status)
      .map((user) => userRow(user, facilities));
  }

  protected filter(status: string) {
    this.status.set(status);
    this.table()?.reload();
  }

  protected startInvite() {
    this.invite.reset({
      name: '',
      email: '',
      role: '',
      facilityId: this.session.facilities.current()?.id ?? '',
    });
    this.error.set('');
    this.inviting.set(true);
  }

  protected async send() {
    if (this.invite.invalid) {
      this.invite.markAllAsTouched();
      return;
    }
    try {
      const user = await this.store.invite(this.invite.getRawValue());
      this.inviting.set(false);
      // On the live service an account is created without access; say so, never drop it silently.
      this.toasts.show(
        'success',
        user.roles.length
          ? `Invitation sent to ${user.email}`
          : `Account created and set-password e-mail sent to ${user.email}. Assign a role and facility before ${user.name} can sign in.`,
      );
      this.table()?.reload();
    } catch (e) {
      const code = e instanceof UserError ? e.code : null;
      const field = code ? ERROR_FIELD[code] : undefined;
      if (code && field) {
        const control = this.invite.controls[field];
        control.setErrors({ rule: ERRORS[code] });
        control.markAsTouched();
      }
      this.error.set(code ? ERRORS[code] : 'Could not send the invitation; try again');
    }
  }

  protected show(user: UserSummary) {
    this.shownId.set(user.id);
    this.showing.set(true);
  }

  /** Runs a safe action at once; one that ends or restores sign-in asks first (04d). */
  protected choose(user: UserSummary, item: AccountItem) {
    if (item.confirm) {
      this.confirming.set({ user, item, text: confirmation(item.action, user) });
      this.confirmOpen.set(true);
      return;
    }
    void this.perform(user, item.action);
  }

  protected async confirmed() {
    const pending = this.confirming();
    this.confirming.set(null);
    if (pending) await this.perform(pending.user, pending.item.action);
  }

  private async perform(user: UserSummary, action: AccountAction) {
    if (!this.canManage()) return;
    try {
      await this.store.account(user.id, action);
      this.toasts.show('success', DONE[action](user));
    } catch (e) {
      const code = e instanceof UserError ? e.code : null;
      this.toasts.show('error', code ? ERRORS[code] : 'Could not change this account; try again');
    }
    this.table()?.reload();
  }

  protected async act(action: string, user: UserSummary) {
    if (action === 'open') {
      this.show(user);
      return;
    }
    if (action === 'disable' && user.status === 'DISABLED') {
      this.toasts.show('info', `${user.name} is already disabled`);
      return;
    }
    if (action === 'enable' && user.status !== 'DISABLED') {
      this.toasts.show('info', `${user.name} is already enabled`);
      return;
    }
    // An invited user has no account to disable yet: the invitation is cancelled instead.
    const run: AccountAction =
      action === 'enable' ? 'enable' : user.status === 'INVITED' ? 'cancel-invitation' : 'disable';
    await this.perform(user, run);
  }
}
