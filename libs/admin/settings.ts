import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  editText,
  formatSetting,
  type OverrideLevel,
  resolveEffective,
  saveErrorText,
  SettingsApi,
  type SettingDetail,
  type SettingKey,
  type SettingScope,
  type SettingValue,
  validateSetting,
  ShellSession,
} from '@arkaa/core';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

/** The allowed range of a numeric or duration key, or empty. */
function rangeText({ type, min, max }: SettingKey): string {
  if (min === undefined) return '';
  return `Allowed: ${min} to ${max}${type === 'duration' ? ' minutes' : ''}.`;
}

/** CFG-S01 Configuration Centre: browse settings, see where a value comes from, override it. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-configuration-centre',
  template: `
    <section class="grid gap-6 p-6 lg:grid-cols-[18rem_1fr]">
      <h1 class="text-page font-semibold lg:col-span-2">Configuration Centre</h1>
      <div>
        <label class="grid gap-1">
          Search settings
          <input type="search" [class]="field" (input)="search($any($event.target).value)" />
        </label>
        @for (group of groups(); track group.module) {
          <h2 class="mt-4 font-semibold">{{ group.module }}</h2>
          <ul class="grid gap-1">
            @for (key of group.keys; track key.key) {
              <li>
                <button
                  type="button"
                  class="min-h-10 w-full rounded px-2 text-left"
                  [attr.aria-current]="selected()?.key?.key === key.key || null"
                  (click)="open(key.key)"
                >
                  {{ key.name }}
                  <span class="block text-sm opacity-70">{{ key.key }}</span>
                </button>
              </li>
            }
          </ul>
        } @empty {
          <p class="mt-4">No settings match.</p>
        }
      </div>
      @if (selected(); as setting) {
        <div class="grid content-start gap-4">
          <h2 class="text-section font-semibold">{{ setting.key.name }}</h2>
          <p>{{ setting.key.description }} {{ text().range }}</p>
          @if (setting.key.requiresApproval) {
            <p class="font-semibold">Needs a second approver</p>
          }
          <table class="text-left" aria-label="Values by level">
            <thead>
              <tr>
                <th class="pr-6">Level</th>
                <th class="pr-6">Applies to</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Default</td>
                <td>Platform</td>
                <td>{{ text().defaultValue }}</td>
              </tr>
              @for (row of text().overrides; track row.level + row.scopeId) {
                <tr>
                  <td class="capitalize">{{ row.level }}</td>
                  <td>{{ row.scopeName }}</td>
                  <td>
                    {{ row.value }}
                    @if (row.pending !== null) {
                      (pending approval: {{ row.pending }})
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <fieldset class="grid max-w-md gap-3 rounded-card border border-border p-4">
            <legend class="px-1 font-semibold">Change the value</legend>
            <label class="grid gap-1">
              Level
              <select
                aria-label="Level"
                [class]="field"
                (change)="setLevel($any($event.target).value)"
              >
                <option value="tenant">Tenant</option>
                <option value="facility">Facility</option>
                <option value="department">Department</option>
              </select>
            </label>
            @if (level() !== 'tenant') {
              <label class="grid gap-1">
                Facility
                <select
                  aria-label="Facility"
                  [class]="field"
                  (change)="setFacility($any($event.target).value)"
                >
                  @for (f of session.facilities.available(); track f.id) {
                    <option [value]="f.id" [selected]="f.id === facilityId()">{{ f.name }}</option>
                  }
                </select>
              </label>
            }
            @if (level() === 'department') {
              <label class="grid gap-1">
                Department
                <select
                  aria-label="Department"
                  [class]="field"
                  (change)="departmentId.set($any($event.target).value); reset()"
                >
                  @for (d of departments(); track d.id) {
                    <option [value]="d.id" [selected]="d.id === departmentId()">
                      {{ d.name }}
                    </option>
                  }
                </select>
              </label>
            }
            <p>Effective here: {{ text().effective }} (from {{ source() }})</p>
            <div class="grid gap-1">
              <span aria-hidden="true">{{ valueLabel() }}</span>
              @switch (setting.key.type) {
                @case ('boolean') {
                  <select
                    [attr.aria-label]="valueLabel()"
                    [class]="field"
                    (change)="draft.set($any($event.target).value)"
                  >
                    <option value="true" [selected]="draft() === 'true'">Yes</option>
                    <option value="false" [selected]="draft() === 'false'">No</option>
                  </select>
                }
                @case ('enum') {
                  <select
                    [attr.aria-label]="valueLabel()"
                    [class]="field"
                    (change)="draft.set($any($event.target).value)"
                  >
                    @for (o of setting.key.options; track o) {
                      <option [value]="o" [selected]="draft() === o">{{ o }}</option>
                    }
                  </select>
                }
                @default {
                  <input
                    [attr.aria-label]="valueLabel()"
                    type="number"
                    [class]="field"
                    [attr.min]="setting.key.min"
                    [attr.max]="setting.key.max"
                    [value]="draft()"
                    (input)="draft.set($any($event.target).value)"
                  />
                }
              }
            </div>
            <button type="button" class="min-h-10 rounded border border-border" (click)="save()">
              Save
            </button>
            @if (error()) {
              <p role="alert" class="text-error">{{ error() }}</p>
            }
            @if (message()) {
              <p role="status">{{ message() }}</p>
            }
          </fieldset>
        </div>
      }
    </section>
  `,
})
export class ConfigurationCentre {
  protected readonly session = inject(ShellSession);
  private readonly api = inject(SettingsApi);
  protected readonly field = field;
  protected readonly groups = signal<{ module: string; keys: SettingKey[] }[]>([]);
  protected readonly selected = signal<SettingDetail | null>(null);
  protected readonly level = signal<OverrideLevel>('tenant');
  protected readonly facilityId = signal('');
  protected readonly departmentId = signal('');
  protected readonly departments = signal<{ id: string; name: string }[]>([]);
  protected readonly draft = signal('');
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly valueLabel = computed(() =>
    this.selected()?.key.type === 'duration' ? 'New value (minutes)' : 'New value',
  );

  private readonly scope = computed<SettingScope>(() =>
    this.level() === 'tenant'
      ? {}
      : this.level() === 'facility'
        ? { facilityId: this.facilityId() }
        : { facilityId: this.facilityId(), departmentId: this.departmentId() },
  );
  private readonly scopeId = computed(() =>
    this.level() === 'tenant' ? null : (this.scope().departmentId ?? this.facilityId()),
  );
  protected readonly effective = computed(() => resolveEffective(this.selected()!, this.scope()));
  protected readonly source = computed(() => {
    const { level, scopeName } = this.effective();
    if (level === 'default' || level === 'tenant')
      return level === 'default' ? 'platform default' : 'tenant';
    return `${level} ${scopeName}`;
  });

  constructor() {
    void this.search('');
  }

  protected async search(text: string): Promise<void> {
    this.groups.set(await this.api.listKeys(text));
  }

  protected async open(key: string): Promise<void> {
    this.selected.set(await this.api.get(key));
    this.reset();
  }

  protected setLevel(level: OverrideLevel): void {
    this.level.set(level);
    if (level !== 'tenant' && !this.facilityId()) {
      void this.setFacility(this.session.facilities.current()?.id ?? '');
    }
    this.reset();
  }

  protected async setFacility(id: string): Promise<void> {
    this.facilityId.set(id);
    this.departments.set(await this.api.departments(id));
    this.departmentId.set(this.departments()[0]?.id ?? '');
    this.reset();
  }

  /** Puts the effective value for the chosen level into the editor and clears messages. */
  protected reset(): void {
    const setting = this.selected();
    if (setting) this.draft.set(editText(setting.key, this.effective().value));
    this.error.set('');
    this.message.set('');
  }

  /** Display texts of the selected setting, derived once (no template method calls, §3.2). */
  protected readonly text = computed(() => {
    const setting = this.selected();
    if (!setting) return { range: '', defaultValue: '', effective: '', overrides: [] };
    const show = (value: SettingValue) => formatSetting(setting.key, value);
    return {
      range: rangeText(setting.key),
      defaultValue: show(setting.key.defaultValue),
      effective: show(this.effective().value),
      overrides: setting.overrides.map((row) => ({
        level: row.level,
        scopeId: row.scopeId,
        scopeName: row.scopeName,
        value: row.value === null ? 'Not set' : show(row.value),
        pending: row.pendingValue === null ? null : show(row.pendingValue),
      })),
    };
  });

  protected async save(): Promise<void> {
    const setting = this.selected()!;
    const checked = validateSetting(setting.key, this.draft());
    this.message.set('');
    if ('error' in checked) return this.error.set(checked.error);
    const current = setting.overrides.find(
      (o) => o.level === this.level() && o.scopeId === this.scopeId(),
    );
    try {
      const { status, detail } = await this.api.setOverride(setting.key.key, {
        level: this.level(),
        scopeId: this.scopeId(),
        value: checked.value,
        expectedVersion: current?.version ?? 0,
      });
      this.selected.set(detail);
      this.error.set('');
      this.message.set(
        status === 'pending' ? 'Saved as pending: needs a second approver.' : 'Saved.',
      );
    } catch (error) {
      this.error.set(saveErrorText(setting.key, error));
      this.selected.set(await this.api.get(setting.key.key));
    }
  }
}
