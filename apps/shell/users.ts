import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  canSignIn,
  ShellSession,
  UserApi,
  UserError,
  type UserErrorCode,
  ROLE_CODES,
  type UserStatus,
  type UserSummary,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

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

/** IAM-S01 user list: search, filter by status, invite, disable and enable. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-users',
  imports: [Drawer],
  template: `
    <section class="grid gap-4 p-6">
      <div class="flex items-center gap-4">
        <h1 class="text-page font-semibold">Users</h1>
        <button type="button" class="ml-auto min-h-10 px-3" (click)="inviting.set(true)">
          Invite user
        </button>
      </div>
      <div class="flex flex-wrap gap-4">
        <label class="grid gap-1">
          Search users
          <input
            type="search"
            [class]="field"
            (input)="text.set($any($event.target).value); load()"
          />
        </label>
        <label class="grid gap-1">
          Status
          <select [class]="field" (change)="status.set($any($event.target).value); load()">
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="INVITED">Invited</option>
            <option value="DISABLED">Disabled</option>
          </select>
        </label>
      </div>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <table class="text-left" aria-label="Users">
        <thead>
          <tr>
            <th class="pr-4">Name</th>
            <th class="pr-4">Login</th>
            <th class="pr-4">Status</th>
            <th class="pr-4">Roles</th>
            <th class="pr-4">Last login</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.user.id) {
            @let u = row.user;
            <tr>
              <td>{{ u.name }}</td>
              <td>{{ u.login }}</td>
              <td>
                {{ u.status }}
                @if (row.noActiveRole) {
                  <span class="block text-sm">Cannot sign in: no active role</span>
                }
              </td>
              <td>{{ row.roles }}</td>
              <td>{{ row.lastLogin }}</td>
              <td>
                @if (u.status === 'DISABLED') {
                  <button type="button" (click)="enable(u)">Enable</button>
                } @else {
                  <button type="button" (click)="disable(u)">Disable</button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6">No users match.</td>
            </tr>
          }
        </tbody>
      </table>
      <arkaa-drawer title="Invite user" [(open)]="inviting">
        <form id="invite" class="grid gap-3" (submit)="$event.preventDefault(); invite()">
          <label class="grid gap-1">
            Full name
            <input [class]="field" #name (input)="draft.name = name.value" />
          </label>
          <label class="grid gap-1">
            Email
            <input type="email" [class]="field" #email (input)="draft.email = email.value" />
          </label>
          <label class="grid gap-1">
            Facility
            <select [class]="field" #fac (change)="draft.facilityId = fac.value">
              @for (f of session.facilities.available(); track f.id) {
                <option [value]="f.id">{{ f.name }}</option>
              }
            </select>
          </label>
          <label class="grid gap-1">
            Role
            <select [class]="field" #role (change)="draft.role = role.value">
              <option value="">Choose a role</option>
              @for (r of roles; track r) {
                <option [value]="r">{{ r }}</option>
              }
            </select>
          </label>
          @if (error()) {
            <p role="alert">{{ error() }}</p>
          }
        </form>
        <button drawer-actions type="submit" form="invite" class="min-h-10 px-3">
          Send invite
        </button>
      </arkaa-drawer>
    </section>
  `,
})
export class Users {
  private readonly api = inject(UserApi);
  protected readonly session = inject(ShellSession);
  protected readonly field = field;
  protected readonly roles = ROLE_CODES;
  protected readonly users = signal<UserSummary[]>([]);
  protected readonly text = signal('');
  protected readonly status = signal<UserStatus | ''>('');
  protected readonly inviting = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');
  /** Table rows with derived display values (no method calls in the template, §3.2). */
  protected readonly rows = computed(() =>
    this.users().map((user) => ({
      user,
      noActiveRole: !canSignIn(user) && user.status !== 'DISABLED',
      roles: user.roles.join(', '),
      lastLogin: user.lastLogin ? user.lastLogin.slice(0, 10) : 'Never',
    })),
  );
  protected draft = { name: '', email: '', facilityId: '', role: '' };

  constructor() {
    void this.load();
  }

  protected async load() {
    const status = this.status();
    this.users.set(
      await this.api.search(status ? { text: this.text(), status } : { text: this.text() }),
    );
  }

  protected async invite() {
    try {
      const facilityId = this.draft.facilityId || this.session.facilities.available()[0]?.id || '';
      const user = await this.api.invite({ ...this.draft, facilityId });
      this.inviting.set(false);
      this.error.set('');
      this.message.set(`Invitation sent to ${user.email}.`);
      await this.load();
    } catch (e) {
      this.error.set(
        e instanceof UserError ? ERRORS[e.code] : 'Could not send the invite; try again',
      );
    }
  }

  protected async disable(u: UserSummary) {
    await this.api.disable(u.id);
    this.message.set(`${u.name} disabled.`);
    await this.load();
  }

  protected async enable(u: UserSummary) {
    await this.api.enable(u.id);
    this.message.set(`${u.name} enabled.`);
    await this.load();
  }
}
