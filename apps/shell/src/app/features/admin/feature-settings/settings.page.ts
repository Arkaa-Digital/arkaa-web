import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  type OverrideLevel,
  saveErrorText,
  SettingsApi,
  type SettingDetail,
  type SettingScope,
  ShellSession,
  validateSetting,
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
import { type SettingsGroup, settingRow, settingsGroups } from './settings-view';

/** A copy of the record without one key. */
function without(record: Record<string, string>, key: string): Record<string, string> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}

/** CFG-S01 Configuration Centre per DOC-007 05: groups on the left, the group's settings on the right. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-configuration-centre',
  imports: [Button, Field, FieldInput, PageHeader, SaveBar, Switch],
  template: `
    <arkaa-page-header
      title="Settings"
      description="Configuration Centre: how the hospital system behaves. Changes apply where you choose under Applies to."
    />
    <div
      class="grid grid-cols-[260px_1fr] items-start gap-4 max-[1100px]:grid-cols-[200px_1fr] max-[640px]:grid-cols-1"
    >
      <nav
        aria-label="Settings groups"
        class="overflow-hidden rounded-card border border-border bg-surface"
      >
        <ul class="m-0 list-none p-0">
          @for (group of groups(); track group.module) {
            <li class="border-b border-border last:border-b-0">
              <button
                arkaaButton
                variant="quiet"
                type="button"
                class="h-auto! w-full flex-col! items-start! gap-0! rounded-none! px-3.5! py-2.5! text-left font-normal! aria-pressed:shadow-[inset_3px_0_0_var(--color-primary)]"
                [attr.aria-pressed]="group.module === selectedModule()"
                (click)="open(group)"
              >
                <span class="text-text">{{ group.label }}</span>
                <span class="text-caption text-text-muted">{{ group.description }}</span>
              </button>
            </li>
          }
        </ul>
      </nav>

      <section
        class="rounded-card border border-border bg-surface"
        aria-labelledby="settings-group-title"
      >
        <div class="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3.5">
          <h2 id="settings-group-title" class="m-0 mr-auto text-section font-semibold">
            {{ groupLabel() }}
          </h2>
          <arkaa-field label="Applies to" class="w-48">
            <select arkaaInput (change)="setPlace($any($event.target).value)">
              <option value="" [selected]="level() === 'tenant'">Whole hospital</option>
              @for (f of session.facilities.available(); track f.id) {
                <option [value]="f.id" [selected]="level() !== 'tenant' && f.id === facilityId()">
                  {{ f.name }}
                </option>
              }
            </select>
          </arkaa-field>
          @if (level() !== 'tenant') {
            <arkaa-field label="Department" class="w-48">
              <select arkaaInput (change)="setDepartment($any($event.target).value)">
                <option value="" [selected]="level() === 'facility'">All departments</option>
                @for (d of departments(); track d.id) {
                  <option [value]="d.id" [selected]="d.id === departmentId()">{{ d.name }}</option>
                }
              </select>
            </arkaa-field>
          }
        </div>
        @for (row of rows(); track row.key.key) {
          <div
            class="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b border-border px-4 py-3.5 last:border-b-0"
          >
            <div class="min-w-0">
              <p class="m-0 font-semibold" [id]="'setting-' + $index">{{ row.name }}</p>
              <p class="m-0 text-dense text-text-muted">{{ row.description }}</p>
            </div>
            <div class="flex items-center gap-1.5">
              @switch (row.key.type) {
                @case ('boolean') {
                  <arkaa-switch
                    [label]="row.name"
                    [checked]="row.value === 'true'"
                    (checkedChange)="setDraft(row.key.key, $event ? 'true' : 'false')"
                  />
                }
                @case ('enum') {
                  <select
                    arkaaInput
                    class="w-44"
                    [attr.aria-labelledby]="'setting-' + $index"
                    (change)="setDraft(row.key.key, $any($event.target).value)"
                  >
                    @for (o of row.options; track o.value) {
                      <option [value]="o.value" [selected]="o.value === row.value">
                        {{ o.label }}
                      </option>
                    }
                  </select>
                }
                @default {
                  <input
                    arkaaInput
                    type="number"
                    class="w-[90px]"
                    [attr.aria-labelledby]="'setting-' + $index"
                    [attr.min]="row.key.min"
                    [attr.max]="row.key.max"
                    [value]="row.value"
                    (input)="setDraft(row.key.key, $any($event.target).value)"
                  />
                  @if (row.unit) {
                    <span class="text-text-muted">{{ row.unit }}</span>
                  }
                }
              }
            </div>
            <p class="col-span-2 m-0 text-caption text-text-muted">{{ row.meta }}</p>
            @if (row.error) {
              <p role="alert" class="col-span-2 m-0 text-caption text-error">{{ row.error }}</p>
            }
          </div>
        } @empty {
          <p class="m-0 p-10 text-center text-text-muted">Choose a group to see its settings.</p>
        }
      </section>
    </div>
    <arkaa-save-bar
      class="fixed! right-0 bottom-0 left-(--arkaa-nav-width) z-20 px-6! shadow-[0_-4px_12px_rgb(42_35_32/0.06)]"
      [dirty]="dirtyKeys().length > 0"
      [saving]="saving()"
      (save)="save()"
      (cancelled)="cancel()"
    />
  `,
})
export class ConfigurationCentre implements HasUnsavedChanges {
  protected readonly session = inject(ShellSession);
  private readonly api = inject(SettingsApi);
  private readonly toasts = inject(Toasts);
  protected readonly groups = signal<SettingsGroup[]>([]);
  protected readonly selectedModule = signal('');
  protected readonly details = signal<SettingDetail[]>([]);
  protected readonly level = signal<OverrideLevel>('tenant');
  protected readonly facilityId = signal('');
  protected readonly departmentId = signal('');
  protected readonly departments = signal<{ id: string; name: string }[]>([]);
  /** Editor text per setting key, only for settings the user changed. */
  protected readonly drafts = signal<Record<string, string>>({});
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly saving = signal(false);

  protected readonly groupLabel = computed(
    () => this.groups().find((g) => g.module === this.selectedModule())?.label ?? 'Settings',
  );
  private readonly scope = computed<SettingScope>(() =>
    this.level() === 'tenant'
      ? {}
      : this.level() === 'facility'
        ? { facilityId: this.facilityId() }
        : { facilityId: this.facilityId(), departmentId: this.departmentId() },
  );
  private readonly scopeId = computed(() =>
    this.level() === 'tenant'
      ? null
      : this.level() === 'facility'
        ? this.facilityId()
        : this.departmentId(),
  );
  /** Rows of the open group at the chosen place, with the user's edits and errors. */
  protected readonly rows = computed(() =>
    this.details().map((detail) => {
      const row = settingRow(detail, this.scope(), this.scopeId(), this.level());
      return {
        ...row,
        value: this.drafts()[row.key.key] ?? row.stored,
        error: this.errors()[row.key.key] ?? '',
      };
    }),
  );
  protected readonly dirtyKeys = computed(() =>
    this.rows()
      .filter((row) => row.value !== row.stored)
      .map((row) => row.key.key),
  );

  constructor() {
    void this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.dirtyKeys().length > 0;
  }

  protected async open(group: SettingsGroup) {
    this.selectedModule.set(group.module);
    this.details.set(await Promise.all(group.keys.map((k) => this.api.get(k.key))));
    this.cancel();
  }

  /** Empty id: the whole hospital (tenant level); otherwise a facility. */
  protected async setPlace(facilityId: string) {
    if (!facilityId) {
      this.level.set('tenant');
      this.cancel();
      return;
    }
    this.level.set('facility');
    this.facilityId.set(facilityId);
    this.departmentId.set('');
    this.departments.set(await this.api.departments(facilityId));
    this.cancel();
  }

  protected setDepartment(departmentId: string) {
    this.departmentId.set(departmentId);
    this.level.set(departmentId ? 'department' : 'facility');
    this.cancel();
  }

  protected setDraft(key: string, value: string) {
    this.drafts.update((drafts) => ({ ...drafts, [key]: value }));
    this.errors.update((errors) => without(errors, key));
  }

  protected cancel() {
    this.drafts.set({});
    this.errors.set({});
  }

  protected async save() {
    const changed = this.rows().filter((row) => row.value !== row.stored);
    const errors: Record<string, string> = {};
    let pending = 0;
    let saved = 0;
    this.saving.set(true);
    for (const row of changed) {
      const checked = validateSetting(row.key, row.value);
      if ('error' in checked) {
        errors[row.key.key] = checked.error;
        continue;
      }
      const detail = this.details().find((d) => d.key.key === row.key.key);
      const current = detail?.overrides.find(
        (o) => o.level === this.level() && o.scopeId === this.scopeId(),
      );
      try {
        const result = await this.api.setOverride(row.key.key, {
          level: this.level(),
          scopeId: this.scopeId(),
          value: checked.value,
          expectedVersion: current?.version ?? 0,
        });
        this.replace(result.detail);
        this.drafts.update((drafts) => without(drafts, row.key.key));
        if (result.status === 'pending') pending++;
        else saved++;
      } catch (error) {
        errors[row.key.key] = saveErrorText(row.key, error);
        this.replace(await this.api.get(row.key.key));
      }
    }
    this.errors.set(errors);
    this.saving.set(false);
    if (saved)
      this.toasts.show('success', saved === 1 ? 'Setting saved' : `${saved} settings saved`);
    if (pending) {
      this.toasts.show(
        'info',
        pending === 1
          ? 'Saved as pending: needs a second approver'
          : `${pending} changes saved as pending: they need a second approver`,
      );
    }
  }

  private replace(detail: SettingDetail) {
    this.details.update((all) => all.map((d) => (d.key.key === detail.key.key ? detail : d)));
  }

  private async load() {
    const groups = settingsGroups(await this.api.listKeys(''));
    this.groups.set(groups);
    const first = groups[0];
    if (first) await this.open(first);
  }
}
