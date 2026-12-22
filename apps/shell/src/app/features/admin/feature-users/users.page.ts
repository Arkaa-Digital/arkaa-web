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
  ROLE_CODES,
  ShellSession,
  UserError,
  type UserErrorCode,
  type UserSummary,
} from '@arkaa/core';
import {
  Button,
  type Column,
  DataTable,
  Drawer,
  Field,
  FieldInput,
  FilterChips,
  Icon,
  type MenuItem,
  PageHeader,
  type TableQuery,
  Toasts,
} from '@arkaa/ui';
import { UsersStore } from '../data-access';
import { roleLabel, statusChips, type UserRow, userRow, userTone } from './users-view';

const ERRORS: Record<UserErrorCode, string> = {
  'not-found': 'This user no longer exists',
  'no-role': 'Choose a role: a user without an active role cannot sign in',
  'unknown-role': 'Choose a role from the list',
  'no-facility': 'Choose a facility for this user',
  'invalid-email': 'Enter a valid email address',
  'duplicate-email': 'A user with this email already exists',
  'duplicate-login': 'A user with this sign-in name already exists',
  'no-name': 'Enter a name',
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

/** IAM-S01 users per DOC-007 04 and 04b: search, status chips, invite, disable and enable. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-users',
  imports: [
    Button,
    DataTable,
    Drawer,
    Field,
    FieldInput,
    FilterChips,
    Icon,
    PageHeader,
    ReactiveFormsModule,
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
        [rowActions]="rowActions"
        maxHeight="none"
        (rowAction)="act($event.action, $event.row.user)"
      />
    </section>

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
  protected readonly rowActions: MenuItem[] = [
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
      this.toasts.show('success', `Invitation sent to ${user.email}`);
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

  protected async act(action: string, user: UserSummary) {
    if (action === 'disable') {
      if (user.status === 'DISABLED') {
        this.toasts.show('info', `${user.name} is already disabled`);
        return;
      }
      await this.store.disable(user.id);
      this.toasts.show('success', `${user.name} disabled`);
    } else {
      if (user.status !== 'DISABLED') {
        this.toasts.show('info', `${user.name} is already enabled`);
        return;
      }
      await this.store.enable(user.id);
      this.toasts.show('success', `${user.name} enabled`);
    }
    this.table()?.reload();
  }
}
