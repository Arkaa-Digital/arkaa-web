import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  type IdentityChange,
  type IdentityErrors,
  type IdentityField,
  type IdentitySettings,
  IdentitySettingsApi,
  IdentitySettingsError,
  type IdentitySettingsDetail,
  PASSWORD_LIMITS,
  ShellSession,
  validateIdentitySettings,
} from '@arkaa/core';
import {
  Button,
  Field,
  FieldInput,
  type HasUnsavedChanges,
  PageHeader,
  SaveBar,
  Switch,
  Toasts,
} from '@arkaa/ui';

/** Permission that allows changes; without it the screen is read-only. */
export const IDENTITY_MANAGE = 'ADMIN.IDENTITY.MANAGE';

type PolicyField = keyof typeof PASSWORD_LIMITS;

/**
 * The password policy is shown read-only with the values in force (WEB-025 scope).
 * Changing it from this screen is not offered; the fields never enter a save.
 */
const POLICY_FIELDS: readonly IdentityField[] = Object.keys(PASSWORD_LIMITS) as PolicyField[];

const POLICY: { field: PolicyField; name: string; description: string; unit: string }[] = [
  {
    field: 'passwordMinLength',
    name: 'Minimum length',
    description: 'Applies to staff who sign in with a password.',
    unit: 'characters',
  },
  {
    field: 'lockAfterFailedAttempts',
    name: 'Lock after failed attempts',
    description: 'The account is locked until an administrator unlocks it.',
    unit: 'attempts',
  },
  {
    field: 'passwordMaxAgeDays',
    name: 'Ask for a new password every',
    description: 'Staff are asked to change their password after this time.',
    unit: 'days',
  },
];

const STAMP = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Kolkata',
});

/** "Changed by Asha Sharma, 10 Dec 2026 16:02" or "Default value". */
export function changeText(change: IdentityChange | undefined): string {
  if (!change) return 'Default value';
  return `Changed by ${change.by}, ${STAMP.format(new Date(change.at)).replace(',', '')}`;
}

/** SEC-S01 Security and sign-in per DOC-007 09: single sign-on and the password policy. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-security-settings',
  imports: [Button, Field, FieldInput, PageHeader, SaveBar, Switch],
  template: `
    <arkaa-page-header
      title="Security and sign-in"
      description="How staff sign in and how strong passwords must be."
    >
      @if (canManage()) {
        <button
          arkaaButton
          actions
          type="button"
          [disabled]="saving() || !dirty()"
          (click)="save()"
        >
          Save
        </button>
      }
    </arkaa-page-header>

    @if (!canManage()) {
      <p class="mt-0 mb-4 rounded-card border border-border bg-surface px-4 py-3 text-text-muted">
        You can view these settings. Ask an administrator who manages sign-in to change them.
      </p>
    }

    @if (draft(); as d) {
      <section
        class="mb-4 rounded-card border border-border bg-surface"
        aria-labelledby="sso-title"
      >
        <h2
          id="sso-title"
          class="m-0 border-b border-border px-4 py-3.5 text-section font-semibold"
        >
          Single sign-on
        </h2>
        <div
          class="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b border-border px-4 py-3.5"
        >
          <div class="min-w-0">
            <p class="m-0 font-semibold">Sign in with your organisation account</p>
            <p class="m-0 text-dense text-text-muted">
              Staff use their existing work account instead of a separate password.
            </p>
          </div>
          <arkaa-switch
            label="Single sign-on"
            [checked]="d.ssoEnabled"
            [disabled]="!canManage()"
            (checkedChange)="set('ssoEnabled', $event)"
          />
          <p class="col-span-2 m-0 text-caption text-text-muted">{{ metas().ssoEnabled }}</p>
          @if (errors()['ssoEnabled']; as error) {
            <p role="alert" class="col-span-2 m-0 text-caption text-error">{{ error }}</p>
          }
        </div>
        @if (d.ssoEnabled) {
          <div class="grid grid-cols-2 gap-4 px-4 py-4 max-[640px]:grid-cols-1">
            <arkaa-field label="Provider name shown on the sign-in page" [required]="true">
              <input
                arkaaInput
                [value]="d.providerName"
                [readOnly]="!canManage()"
                [attr.aria-invalid]="!!errors()['providerName']"
                (input)="set('providerName', $any($event.target).value)"
              />
              @if (errors()['providerName']; as error) {
                <p role="alert" class="m-0 text-caption text-error">{{ error }}</p>
              }
            </arkaa-field>
            <arkaa-field label="Sign-in address" hint="Given by your IT team" [required]="true">
              <input
                arkaaInput
                type="url"
                [value]="d.signInAddress"
                [readOnly]="!canManage()"
                [attr.aria-invalid]="!!errors()['signInAddress']"
                (input)="set('signInAddress', $any($event.target).value)"
              />
              @if (errors()['signInAddress']; as error) {
                <p role="alert" class="m-0 text-caption text-error">{{ error }}</p>
              }
            </arkaa-field>
          </div>
        }
      </section>

      <section class="rounded-card border border-border bg-surface" aria-labelledby="pw-title">
        <h2 id="pw-title" class="m-0 border-b border-border px-4 py-3.5 text-section font-semibold">
          Passwords
        </h2>
        @for (row of policy; track row.field) {
          <div
            class="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b border-border px-4 py-3.5 last:border-b-0"
          >
            <div class="min-w-0">
              <p class="m-0 font-semibold" [id]="'policy-' + row.field">{{ row.name }}</p>
              <p class="m-0 text-dense text-text-muted">{{ row.description }}</p>
            </div>
            <div class="flex items-center gap-1.5">
              <input
                arkaaInput
                type="number"
                class="w-[90px]"
                [attr.aria-labelledby]="'policy-' + row.field"
                [attr.min]="limits[row.field].min"
                [attr.max]="limits[row.field].max"
                [value]="d[row.field]"
                [readOnly]="true"
                aria-readonly="true"
                tabindex="-1"
                [attr.aria-invalid]="!!errors()[row.field]"
                (input)="set(row.field, +$any($event.target).value)"
              />
              <span class="text-text-muted">{{ row.unit }}</span>
            </div>
            <p class="col-span-2 m-0 text-caption text-text-muted">{{ metas()[row.field] }}</p>
            @if (errors()[row.field]; as error) {
              <p role="alert" class="col-span-2 m-0 text-caption text-error">{{ error }}</p>
            }
          </div>
        }
      </section>
      <div class="h-20" aria-hidden="true"></div>
    }

    @if (canManage()) {
      <arkaa-save-bar
        class="fixed! right-0 bottom-0 left-(--arkaa-nav-width) z-20 px-6! shadow-[0_-4px_12px_rgb(42_35_32/0.06)]"
        [dirty]="dirty()"
        [saving]="saving()"
        (save)="save()"
        (cancelled)="cancel()"
      />
    }
  `,
})
export class SecuritySettings implements HasUnsavedChanges {
  private readonly session = inject(ShellSession);
  private readonly api = inject(IdentitySettingsApi);
  private readonly toasts = inject(Toasts);
  protected readonly policy = POLICY;
  protected readonly limits = PASSWORD_LIMITS;
  protected readonly stored = signal<IdentitySettingsDetail | null>(null);
  protected readonly draft = signal<IdentitySettings | null>(null);
  protected readonly errors = signal<IdentityErrors>({});
  protected readonly saving = signal(false);
  protected readonly canManage = computed(() =>
    this.session.permissions().includes(IDENTITY_MANAGE),
  );
  protected readonly dirty = computed(() => {
    const stored = this.stored()?.settings;
    const draft = this.draft();
    if (!stored || !draft) return false;
    return (Object.keys(stored) as IdentityField[]).some((f) => stored[f] !== draft[f]);
  });

  /** "Changed by …" or "Default value" per field. */
  protected readonly metas = computed(() => {
    const changes = this.stored()?.changes ?? {};
    return Object.fromEntries(
      (['ssoEnabled', ...POLICY.map((p) => p.field)] as IdentityField[]).map((f) => [
        f,
        changeText(changes[f]),
      ]),
    ) as Record<IdentityField, string>;
  });

  constructor() {
    void this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected set<F extends IdentityField>(field: F, value: IdentitySettings[F]) {
    if (!this.canManage() || POLICY_FIELDS.includes(field)) return;
    this.draft.update((d) => (d ? { ...d, [field]: value } : d));
    this.errors.update((e) => {
      const copy = { ...e };
      delete copy[field];
      return copy;
    });
  }

  protected cancel() {
    const stored = this.stored();
    this.draft.set(stored ? { ...stored.settings } : null);
    this.errors.set({});
  }

  protected async save() {
    const draft = this.draft();
    const stored = this.stored();
    if (!draft || !stored || !this.canManage() || !this.dirty()) return;
    const errors = validateIdentitySettings(draft);
    if (Object.keys(errors).length) {
      this.errors.set(errors);
      return;
    }
    this.saving.set(true);
    try {
      const saved = await this.api.save(draft, stored.version);
      this.stored.set(saved);
      this.cancel();
      this.toasts.show('success', 'Security settings saved');
    } catch (error) {
      if (error instanceof IdentitySettingsError && error.field) {
        this.errors.set({ [error.field]: error.message });
      } else {
        this.toasts.show(
          'error',
          error instanceof IdentitySettingsError
            ? error.message
            : 'The settings could not be saved. Try again.',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }

  private async load() {
    this.stored.set(await this.api.get());
    this.cancel();
  }
}
