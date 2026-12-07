import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  holdsAdmin,
  type PermissionEntry,
  RoleApi,
  type RoleDetail,
  RoleError,
  type RoleSummary,
} from '@arkaa/core';

const field = 'min-h-10 rounded border border-border bg-surface px-2';
const button = 'min-h-10 rounded border border-border px-3 disabled:opacity-50';

/** IAM-S03 Roles and Permissions: clone default roles, tick permissions, see who holds a role. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-roles',
  template: `
    <section class="grid gap-6 p-6 lg:grid-cols-[16rem_1fr]">
      <h1 class="text-page font-semibold lg:col-span-2">Roles and permissions</h1>
      <ul class="grid content-start gap-1" aria-label="Roles">
        @for (r of roles(); track r.code) {
          <li>
            <button
              type="button"
              class="min-h-10 w-full rounded px-2 text-left"
              [attr.aria-current]="role()?.code === r.code || null"
              (click)="open(r.code)"
            >
              {{ r.name }}{{ r.template ? ' (template)' : '' }}
            </button>
          </li>
        }
      </ul>
      @if (role(); as r) {
        <div class="grid content-start gap-4">
          <h2 class="text-section font-semibold">{{ r.name }} · {{ r.code }}</h2>
          @if (r.template) {
            <p>Default role: a read-only template. Clone it to change permissions.</p>
          }
          <div class="flex flex-wrap items-end gap-2">
            <label class="grid gap-1">
              New role code
              <input
                [class]="field"
                [value]="newCode()"
                (input)="newCode.set($any($event.target).value)"
              />
            </label>
            <label class="grid gap-1">
              New role name
              <input
                [class]="field"
                [value]="newName()"
                (input)="newName.set($any($event.target).value)"
              />
            </label>
            <button type="button" [class]="button" (click)="clone()">Clone</button>
          </div>
          <table class="text-left" aria-label="Permissions">
            <thead>
              <tr>
                <th class="pr-6">Module · screen</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (row of grid(); track row.key) {
                <tr class="border-t border-border">
                  <th class="py-2 pr-6 font-normal">{{ row.module }} · {{ row.screen }}</th>
                  <td class="flex flex-wrap gap-4 py-2">
                    @for (cell of row.actions; track cell.code) {
                      <label class="flex items-center gap-1">
                        <input
                          type="checkbox"
                          [attr.aria-label]="cell.code"
                          [disabled]="r.template"
                          [checked]="cell.ticked"
                          (change)="tick(cell.code, $any($event.target).checked)"
                        />
                        {{ cell.action }}
                      </label>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              [disabled]="r.template || adminHeld()"
              [checked]="mfa() || adminHeld()"
              (change)="mfa.set($any($event.target).checked)"
            />
            Requires MFA
          </label>
          @if (adminHeld()) {
            <p>Required: this role holds admin permissions.</p>
          }
          <button
            type="button"
            [class]="button + ' justify-self-start'"
            [disabled]="r.template"
            (click)="save()"
          >
            Save
          </button>
          @if (error()) {
            <p role="alert" class="text-error">{{ error() }}</p>
          }
          @if (message()) {
            <p role="status">{{ message() }}</p>
          }
          <h3 class="font-semibold">Who has this role</h3>
          <ul>
            @for (h of r.holders; track h.id) {
              <li>{{ h.name }}</li>
            } @empty {
              <li>Nobody yet.</li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class Roles {
  private readonly api = inject(RoleApi);
  protected readonly field = field;
  protected readonly button = button;
  protected readonly roles = signal<RoleSummary[]>([]);
  protected readonly role = signal<RoleDetail | null>(null);
  protected readonly catalogue = signal<PermissionEntry[]>([]);
  protected readonly ticked = signal(new Set<string>());
  protected readonly mfa = signal(false);
  protected readonly newCode = signal('');
  protected readonly newName = signal('');
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly adminHeld = computed(() => holdsAdmin([...this.ticked()], this.catalogue()));

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    const [roles, catalogue] = await Promise.all([this.api.list(), this.api.catalogue()]);
    this.roles.set(roles);
    // BR-IAM-02: platform permissions never appear in the grid.
    this.catalogue.set(catalogue.filter((entry) => entry.module !== 'SA'));
  }

  /** Permission grid rows: one code per action, ticked or not (no template method calls, §3.2). */
  protected readonly grid = computed(() => {
    const ticked = this.ticked();
    return this.catalogue().map((entry) => ({
      key: `${entry.module}.${entry.screen}`,
      module: entry.module,
      screen: entry.screen,
      actions: entry.actions.map((action) => {
        const code = `${entry.module}.${entry.screen}.${action}`;
        return { action, code, ticked: ticked.has(code) };
      }),
    }));
  });

  protected async open(code: string): Promise<void> {
    this.show(await this.api.get(code));
    this.error.set('');
    this.message.set('');
  }

  protected tick(permission: string, on: boolean): void {
    const next = new Set(this.ticked());
    if (on) next.add(permission);
    else next.delete(permission);
    this.ticked.set(next);
  }

  protected async clone(): Promise<void> {
    await this.run(async () => {
      const copy = await this.api.clone(this.role()!.code, {
        code: this.newCode().trim(),
        name: this.newName(),
      });
      this.roles.set(await this.api.list());
      this.show(copy);
      this.newCode.set('');
      this.newName.set('');
      return `Cloned as ${copy.code}.`;
    });
  }

  protected async save(): Promise<void> {
    await this.run(async () => {
      const mfa = this.mfa() || this.adminHeld();
      this.show(await this.api.setPermissions(this.role()!.code, [...this.ticked()], mfa));
      return 'Saved.';
    });
  }

  private async run(action: () => Promise<string>): Promise<void> {
    this.error.set('');
    this.message.set('');
    try {
      this.message.set(await action());
    } catch (error) {
      this.error.set(error instanceof RoleError ? error.message : 'Could not save. Try again.');
    }
  }

  private show(role: RoleDetail): void {
    this.role.set(role);
    this.ticked.set(new Set(role.permissions));
    this.mfa.set(role.requiresMfa);
  }
}
