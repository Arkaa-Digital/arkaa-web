import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  type IdentityProvider,
  IdentityProviderError,
  IdentityProvidersApi,
  PROVIDER_TYPES,
  providerInput,
  type ProviderField,
  type ProviderInput,
  type ProviderType,
  validateProvider,
} from '@arkaa/core';
import {
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  FieldInput,
  Icon,
  Notice,
  Toasts,
} from '@arkaa/ui';
import {
  PROVIDER_ACTIONS,
  providerColumns,
  type ProviderRow,
  providerRows,
} from './providers-view';

type TestResult = { passed: boolean; message: string } | null;

const FAILED = 'Something went wrong. Nothing was changed; try again.';

/**
 * Identity providers of SEC-S01 (DOC-007 09b-09e, WEB-031): list, add and edit in a drawer with a
 * write-only secret, connection test, enable only after a passed test, delete with confirmation.
 * Without the manage permission the list is read-only.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-identity-providers',
  imports: [
    Button,
    ConfirmDialog,
    DataTable,
    Drawer,
    Field,
    FieldInput,
    Icon,
    Notice,
    ReactiveFormsModule,
  ],
  template: `
    <section class="mb-4 rounded-card border border-border bg-surface" aria-labelledby="idp-title">
      <div class="flex items-center gap-3 border-b border-border px-4 py-3">
        <h2 id="idp-title" class="m-0 mr-auto text-section font-semibold">Identity providers</h2>
        @if (canManage()) {
          <button arkaaButton variant="secondary" type="button" (click)="add()">
            <arkaa-icon name="add" [size]="18" />Add provider
          </button>
        }
      </div>
      <arkaa-data-table
        label="Identity providers"
        [columns]="columns()"
        [source]="source"
        [rowKey]="rowKey"
        [rowLabel]="rowName"
        [rowActions]="canManage() ? actions : []"
        [plain]="true"
        [selectable]="false"
        [flush]="true"
        [sortIcons]="true"
        [searchShortcut]="false"
        [initialSort]="byName"
        maxHeight="none"
        (open)="canManage() && edit($event.provider)"
        (rowAction)="act($event.action, $event.row.provider)"
        (toggled)="toggle($event.row.provider, $event.checked)"
      />
      <p class="m-0 border-t border-border px-4 py-3 text-body">
        Save a provider first, then test it from its row menu; it can be enabled only after its test
        passes. Changing the issuer, client ID or secret clears the test and disables it until
        tested again. Client secrets are stored encrypted and never shown. Without the identity
        management permission this page is read only.
      </p>
    </section>

    <arkaa-drawer
      [title]="drawerTitle()"
      width="narrow"
      [(open)]="drawerOpen"
      (closed)="forgetSecret()"
    >
      <form id="provider" class="grid gap-3.5" [formGroup]="form" (ngSubmit)="save()">
        @if (result(); as r) {
          <arkaa-notice
            [title]="r.passed ? 'Test passed' : 'Connection failed'"
            [tone]="r.passed ? 'success' : 'error'"
            [role]="r.passed ? 'status' : 'alert'"
            >{{ r.message }}</arkaa-notice
          >
        }
        <arkaa-field
          label="Type"
          [required]="true"
          hint="OpenID Connect or SAML, as your IT team uses"
        >
          <select arkaaInput formControlName="type">
            @for (t of types; track t.code) {
              <option [value]="t.code">{{ t.label }}</option>
            }
          </select>
        </arkaa-field>
        <arkaa-field label="Name on the sign-in page" [required]="true" hint="Up to 80 characters">
          <input arkaaInput formControlName="displayName" maxlength="80" />
        </arkaa-field>
        <arkaa-field
          label="Metadata address"
          [required]="true"
          hint="Issuer or SAML metadata address; HTTPS only; given by your IT team"
        >
          <input arkaaInput type="url" formControlName="issuer" />
        </arkaa-field>
        <arkaa-field label="Client or entity ID" [required]="true">
          <input arkaaInput formControlName="clientId" />
        </arkaa-field>
        <arkaa-field
          label="Client secret"
          [required]="!editing()"
          hint="Stored encrypted and never shown. Not used by SAML providers."
        >
          <input
            arkaaInput
            type="password"
            autocomplete="new-password"
            placeholder="Enter to set or replace"
            formControlName="clientSecret"
          />
        </arkaa-field>
        <arkaa-field
          label="Allowed email domains"
          [required]="true"
          hint="Only staff with these email domains can sign in with this provider; up to 20, separated by commas"
        >
          <input arkaaInput formControlName="allowedDomains" />
        </arkaa-field>
        <label class="flex items-start gap-2.5">
          <input
            type="checkbox"
            class="mt-1 size-4 accent-primary"
            formControlName="autoCreateUsers"
          />
          <span>
            <span class="block font-semibold">Create an account at first sign-in</span>
            <span class="block text-caption text-text-muted">
              Off: an administrator adds each user first. Even when on, a new account gets no
              facility or role until an administrator assigns one.
            </span>
          </span>
        </label>
      </form>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="drawerOpen.set(false)"
      >
        Close
      </button>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="submit"
        form="provider"
        [disabled]="busy()"
      >
        Save
      </button>
      <button drawer-actions arkaaButton type="button" [disabled]="busy()" (click)="saveAndTest()">
        Test connection
      </button>
    </arkaa-drawer>

    <arkaa-confirm-dialog
      [title]="'Delete ' + (deleting()?.displayName ?? '') + '?'"
      message="Staff can no longer sign in with this provider. Their accounts and history are kept. A provider that is the only way anyone can sign in cannot be deleted."
      confirmLabel="Delete provider"
      [destructive]="true"
      [(open)]="confirming"
      (confirmed)="remove()"
    />
  `,
})
export class IdentityProviders {
  private readonly api = inject(IdentityProvidersApi);
  private readonly toasts = inject(Toasts);
  private readonly table = viewChild(DataTable);

  readonly canManage = input(false);
  /** Enabled providers after every load, for the single sign-on rule of the settings. */
  readonly enabledCount = output<number>();

  protected readonly types = PROVIDER_TYPES;
  protected readonly actions = PROVIDER_ACTIONS;
  protected readonly byName = { key: 'name', direction: 'asc' } as const;
  protected readonly columns = computed(() => providerColumns(this.canManage()));
  protected readonly providers = signal<IdentityProvider[]>([]);
  protected readonly editing = signal<IdentityProvider | null>(null);
  protected readonly deleting = signal<IdentityProvider | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);
  protected readonly result = signal<TestResult>(null);
  protected readonly drawerTitle = computed(() => this.editing()?.displayName ?? 'Add provider');

  protected readonly form = new FormGroup({
    type: new FormControl<ProviderType>('OIDC', { nonNullable: true }),
    displayName: new FormControl('', { nonNullable: true }),
    issuer: new FormControl('', { nonNullable: true }),
    clientId: new FormControl('', { nonNullable: true }),
    clientSecret: new FormControl('', { nonNullable: true }),
    allowedDomains: new FormControl('', { nonNullable: true }),
    autoCreateUsers: new FormControl(false, { nonNullable: true }),
  });

  protected readonly rowKey = (row: ProviderRow) => row.id;
  protected readonly rowName = (row: ProviderRow) => row.name;
  protected readonly source = async () => ({
    rows: providerRows(this.providers()),
    nextCursor: null,
  });

  constructor() {
    void this.load();
  }

  protected add() {
    this.open(null);
  }

  protected edit(provider: IdentityProvider) {
    this.open(provider);
  }

  protected act(action: string, provider: IdentityProvider) {
    if (!this.canManage() || this.busy()) return;
    if (action === 'edit') this.edit(provider);
    else if (action === 'test') void this.test(provider);
    else if (action === 'delete') {
      this.deleting.set(provider);
      this.confirming.set(true);
    }
  }

  protected async toggle(provider: IdentityProvider, enable: boolean) {
    // One change at a time: the switch shows the stored value until the list is reloaded.
    if (!this.canManage() || this.busy()) return;
    await this.attempt(async () => {
      await (enable ? this.api.enable(provider.id) : this.api.disable(provider.id));
      this.toasts.show('success', `${provider.displayName} ${enable ? 'enabled' : 'disabled'}`);
    });
  }

  protected async save(): Promise<IdentityProvider | null> {
    if (!this.canManage() || this.busy()) return null;
    const value = this.form.getRawValue() as ProviderInput;
    const editing = this.editing();
    const errors = validateProvider(value, editing !== null);
    if (this.showErrors(errors)) return null;
    let saved: IdentityProvider | null = null;
    await this.attempt(async () => {
      saved = editing ? await this.api.update(editing.id, value) : await this.api.add(value);
      this.editing.set(saved);
      this.result.set(null);
      this.form.reset(providerInput(saved));
      this.toasts.show('success', 'Provider saved');
    });
    return saved;
  }

  /** Saves pending changes first, so only a saved provider is ever tested. */
  protected async saveAndTest() {
    const stored = this.editing();
    const provider = !stored || this.form.dirty ? await this.save() : stored;
    if (provider) await this.test(provider, true);
  }

  protected async remove() {
    const provider = this.deleting();
    if (!provider || !this.canManage()) return;
    await this.attempt(async () => {
      await this.api.remove(provider.id);
      this.toasts.show('success', `${provider.displayName} deleted`);
    });
    this.deleting.set(null);
  }

  /** A typed secret never outlives the drawer. */
  protected forgetSecret() {
    this.form.controls.clientSecret.reset('');
  }

  private open(provider: IdentityProvider | null) {
    if (!this.canManage()) return;
    this.editing.set(provider);
    this.result.set(null);
    this.form.reset(providerInput(provider));
    this.drawerOpen.set(true);
  }

  private async test(provider: IdentityProvider, inDrawer = false) {
    this.busy.set(true);
    try {
      const tested = await this.api.test(provider.id);
      if (inDrawer) {
        this.editing.set(tested);
        this.result.set({
          passed: true,
          message: 'The saved provider answered. You can now enable it from the list.',
        });
      } else this.toasts.show('success', `${provider.displayName}: test passed`);
    } catch (error) {
      const message = error instanceof IdentityProviderError ? error.message : FAILED;
      if (inDrawer) this.result.set({ passed: false, message });
      else this.toasts.show('error', message);
    } finally {
      // Busy until the list shows the stored state, so a switch cannot ask twice meanwhile.
      await this.load();
      this.busy.set(false);
    }
  }

  private showErrors(errors: Partial<Record<ProviderField, string>>): boolean {
    const entries = Object.entries(errors) as [ProviderField, string][];
    for (const [field, message] of entries) {
      const control = this.form.controls[field];
      control.setErrors({ invalid: message });
      control.markAsTouched();
    }
    return entries.length > 0;
  }

  private async attempt(action: () => Promise<void>) {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      this.toasts.show('error', error instanceof IdentityProviderError ? error.message : FAILED);
    } finally {
      // Busy until the list shows the stored state, so a switch cannot ask twice meanwhile.
      await this.load();
      this.busy.set(false);
    }
  }

  private async load() {
    try {
      this.providers.set(await this.api.list());
    } catch (error) {
      this.toasts.show(
        'error',
        error instanceof IdentityProviderError
          ? error.message
          : 'The providers could not be loaded. Reload the page to try again.',
      );
    }
    this.enabledCount.emit(this.providers().filter((p) => p.enabled).length);
    this.table()?.reload();
  }
}
