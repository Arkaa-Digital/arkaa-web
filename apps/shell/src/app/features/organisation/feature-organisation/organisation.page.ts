import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import {
  facilityToday,
  FACILITY_TYPES,
  type FacilityRecord,
  type FieldErrors,
  type NewFacility,
  OrganisationError,
  type TenantProfile,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';
import { FacilitiesStore } from '../data-access';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

const emptyFacility = (): NewFacility => ({
  code: '',
  name: '',
  type: 'HOSPITAL',
  stateCode: '',
  timezone: '',
  hfrId: null,
  nabhStatus: 'NONE',
  gstin: null,
});

const errorText = (e: unknown, fallback: string) =>
  e instanceof OrganisationError && e.code === 'duplicate-code'
    ? 'This facility code is already used in the tenant'
    : e instanceof OrganisationError && e.code === 'invalid'
      ? 'Check the highlighted fields'
      : fallback;

/** TEN-S01 tenant profile and TEN-S02 facility list. */
@Component({
  selector: 'arkaa-organisation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Drawer],
  template: `
    <section class="grid max-w-5xl gap-6 p-6">
      <h1 class="text-page font-semibold">Organisation</h1>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      @if (profile(); as p) {
        <form
          class="grid max-w-xl gap-3"
          aria-label="Tenant profile"
          (submit)="$event.preventDefault(); saveProfile()"
        >
          <h2 class="text-section font-semibold">Tenant profile ({{ p.code }})</h2>
          @for (row of profileRows(); track row.field.key) {
            <label class="grid gap-1">
              {{ row.field.label }}
              <input
                [class]="field"
                [value]="row.value"
                (input)="row.field.set(p, $any($event.target).value)"
              />
              @if (profileErrors()[row.field.key]; as err) {
                <span role="alert">{{ err }}</span>
              }
            </label>
          }
          <button type="submit" class="min-h-10 justify-self-start px-3">Save profile</button>
        </form>
      }
      <div class="flex items-center gap-4">
        <h2 class="text-section font-semibold">Facilities</h2>
        <button type="button" class="ml-auto min-h-10 px-3" (click)="edit(null)">
          Add facility
        </button>
      </div>
      <table class="text-left" aria-label="Facilities">
        <thead>
          <tr>
            <th class="pr-4">Code</th>
            <th class="pr-4">Name</th>
            <th class="pr-4">Type</th>
            <th class="pr-4">GSTIN</th>
            <th class="pr-4">Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (f of facilities(); track f.id) {
            <tr>
              <td>{{ f.code }}</td>
              <td>{{ f.name }}</td>
              <td>{{ f.type }}</td>
              <td>{{ f.gstin ?? '-' }}</td>
              <td>
                {{
                  f.active
                    ? f.inactiveFrom
                      ? 'Active until ' + f.inactiveFrom
                      : 'Active'
                    : 'Inactive from ' + f.inactiveFrom
                }}
              </td>
              <td class="flex gap-2">
                <button type="button" (click)="edit(f)">Edit</button>
                @if (f.active && !f.inactiveFrom) {
                  <button type="button" (click)="deactivate(f)">Deactivate</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      <arkaa-drawer [title]="editingId() ? 'Edit facility' : 'Add facility'" [(open)]="drawerOpen">
        <form id="facility" class="grid gap-3" (submit)="$event.preventDefault(); saveFacility()">
          <label class="grid gap-1">
            Facility code
            <input
              [class]="field"
              [value]="draft.code"
              [readOnly]="!!editingId()"
              (input)="draft.code = $any($event.target).value"
            />
            @if (facilityErrors()['code']; as err) {
              <span role="alert">{{ err }}</span>
            }
          </label>
          <label class="grid gap-1">
            Facility name
            <input
              [class]="field"
              [value]="draft.name"
              (input)="draft.name = $any($event.target).value"
            />
            @if (facilityErrors()['name']; as err) {
              <span role="alert">{{ err }}</span>
            }
          </label>
          <label class="grid gap-1">
            Facility type
            <select [class]="field" (change)="draft.type = $any($event.target).value">
              @for (t of types; track t) {
                <option [value]="t" [selected]="t === draft.type">{{ t }}</option>
              }
            </select>
          </label>
          <label class="grid gap-1">
            State code
            <input
              [class]="field"
              [value]="draft.stateCode"
              (input)="draft.stateCode = $any($event.target).value"
            />
            @if (facilityErrors()['stateCode']; as err) {
              <span role="alert">{{ err }}</span>
            }
          </label>
          <label class="grid gap-1">
            Time zone (empty = tenant default)
            <input
              [class]="field"
              [value]="draft.timezone"
              (input)="draft.timezone = $any($event.target).value"
            />
          </label>
          <label class="grid gap-1">
            HFR ID (optional)
            <input
              [class]="field"
              [value]="draft.hfrId ?? ''"
              (input)="draft.hfrId = $any($event.target).value"
            />
          </label>
          <label class="grid gap-1">
            NABH status
            <select [class]="field" (change)="draft.nabhStatus = $any($event.target).value">
              @for (n of nabh; track n) {
                <option [value]="n" [selected]="n === draft.nabhStatus">{{ n }}</option>
              }
            </select>
          </label>
          <label class="grid gap-1">
            Facility GSTIN (optional)
            <input
              [class]="field"
              [value]="draft.gstin ?? ''"
              (input)="draft.gstin = $any($event.target).value"
            />
            @if (facilityErrors()['gstin']; as err) {
              <span role="alert">{{ err }}</span>
            }
          </label>
          @if (drawerError()) {
            <p role="alert">{{ drawerError() }}</p>
          }
        </form>
        <button drawer-actions type="submit" form="facility" class="min-h-10 px-3">
          Save facility
        </button>
      </arkaa-drawer>
    </section>
  `,
})
export class Organisation {
  private readonly store = inject(FacilitiesStore);
  protected readonly field = field;
  protected readonly types = FACILITY_TYPES;
  protected readonly nabh = ['NONE', 'ENTRY_LEVEL', 'ACCREDITED'];
  /** Editable copy of the stored profile; reset whenever the store's profile changes. */
  protected readonly profile = linkedSignal<TenantProfile | null>(() => {
    const p = this.store.profile();
    return p ? { ...p, contact: { ...p.contact } } : null;
  });
  /** Clock for the deactivation date; tests set a fixed time. */
  now: () => Date = () => new Date();
  protected readonly facilities = this.store.entities;
  protected readonly profileErrors = signal<FieldErrors>({});
  protected readonly facilityErrors = signal<FieldErrors>({});
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected draft = emptyFacility();

  protected readonly profileFields: {
    key: string;
    label: string;
    get: (p: TenantProfile) => string | null;
    set: (p: TenantProfile, v: string) => void;
  }[] = [
    {
      key: 'legalName',
      label: 'Legal name',
      get: (p) => p.legalName,
      set: (p, v) => (p.legalName = v),
    },
    {
      key: 'displayName',
      label: 'Display name',
      get: (p) => p.displayName,
      set: (p, v) => (p.displayName = v),
    },
    {
      key: 'defaultTimezone',
      label: 'Time zone',
      get: (p) => p.defaultTimezone,
      set: (p, v) => (p.defaultTimezone = v),
    },
    {
      key: 'contactName',
      label: 'Contact name',
      get: (p) => p.contact.name,
      set: (p, v) => (p.contact.name = v),
    },
    {
      key: 'mobile',
      label: 'Contact mobile',
      get: (p) => p.contact.mobile,
      set: (p, v) => (p.contact.mobile = v),
    },
    {
      key: 'email',
      label: 'Contact email',
      get: (p) => p.contact.email,
      set: (p, v) => (p.contact.email = v),
    },
    {
      key: 'billingGstin',
      label: 'Billing GSTIN (optional)',
      get: (p) => p.billingGstin,
      set: (p, v) => (p.billingGstin = v || null),
    },
  ];
  /** Profile inputs with their current values (no method calls in the template, §3.2). */
  protected readonly profileRows = computed(() => {
    const p = this.profile();
    return p ? this.profileFields.map((field) => ({ field, value: field.get(p) ?? '' })) : [];
  });

  constructor() {
    void this.load();
  }

  protected async saveProfile() {
    const p = this.profile();
    if (!p) return;
    this.message.set('');
    try {
      await this.store.saveProfile(p);
      this.profileErrors.set({});
      this.message.set('Profile saved.');
    } catch (e) {
      this.profileErrors.set(e instanceof OrganisationError ? e.fields : {});
    }
  }

  protected edit(f: FacilityRecord | null) {
    this.draft = f ? { ...f } : emptyFacility();
    this.editingId.set(f?.id ?? null);
    this.facilityErrors.set({});
    this.drawerError.set('');
    this.drawerOpen.set(true);
  }

  protected async saveFacility() {
    const id = this.editingId();
    try {
      if (id) await this.store.updateFacility(id, this.draft);
      else await this.store.addFacility(this.draft);
      this.drawerOpen.set(false);
      this.message.set('Facility saved.');
    } catch (e) {
      this.facilityErrors.set(e instanceof OrganisationError ? e.fields : {});
      this.drawerError.set(errorText(e, 'Could not save the facility; try again'));
    }
  }

  protected async deactivate(f: FacilityRecord) {
    const from = facilityToday(f.timezone, this.profile()?.defaultTimezone, this.now());
    await this.store.deactivate(f.id, from);
    this.message.set(`${f.name} deactivated from ${from}.`);
  }

  private async load() {
    await this.store.load();
  }
}
