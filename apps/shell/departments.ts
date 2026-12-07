import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  type CostCentre,
  type Department,
  type DepartmentInput,
  DEPARTMENT_TYPES,
  type FieldErrors,
  OrganisationStructureApi,
  OrganisationStructureError,
  ShellSession,
  validateDepartment,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

type DepartmentForm = { [K in keyof DepartmentInput]: FormControl<DepartmentInput[K]> };

const emptyDepartment = (): DepartmentInput => ({
  code: '',
  name: '',
  type: 'CLINICAL',
  specialty: null,
  costCentreId: null,
});

/** Turns an adapter failure into field errors or one message for the drawer. */
export function structureErrors(e: unknown): { fields: FieldErrors; message: string } {
  if (!(e instanceof OrganisationStructureError)) {
    return { fields: {}, message: 'Could not save; try again' };
  }
  if (e.code === 'duplicate-code') {
    return { fields: {}, message: 'This code is already used in the facility' };
  }
  if (e.code === 'not-allowed') return { fields: {}, message: 'This change is not allowed' };
  if (e.code === 'not-found') return { fields: {}, message: 'The record no longer exists' };
  return { fields: e.fields, message: 'Check the highlighted fields' };
}

/** TEN-S03 departments and cost centres of the current facility. */
@Component({
  selector: 'arkaa-departments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Drawer, ReactiveFormsModule],
  template: `
    <section class="grid max-w-5xl gap-6 p-6">
      <div class="flex items-center gap-4">
        <h1 class="text-page font-semibold">Departments</h1>
        <button type="button" class="ml-auto min-h-10 px-3" (click)="edit(null)">
          Add department
        </button>
      </div>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <table class="text-left" aria-label="Departments">
        <thead>
          <tr>
            <th class="pr-4">Code</th>
            <th class="pr-4">Name</th>
            <th class="pr-4">Type</th>
            <th class="pr-4">Specialty</th>
            <th class="pr-4">Cost centre</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (d of departments(); track d.id) {
            <tr>
              <td>{{ d.code }}</td>
              <td>{{ d.name }}</td>
              <td>{{ d.type }}</td>
              <td>{{ d.specialty ?? '-' }}</td>
              <td>{{ centreName(d.costCentreId) }}</td>
              <td><button type="button" (click)="edit(d)">Edit</button></td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6">No departments yet</td>
            </tr>
          }
        </tbody>
      </table>
      <arkaa-drawer
        [title]="editing() ? 'Edit department' : 'Add department'"
        [(open)]="drawerOpen"
      >
        <form id="department" class="grid gap-3" [formGroup]="form" (ngSubmit)="save()">
          <label class="grid gap-1">
            Department code
            <input [class]="field" formControlName="code" [readOnly]="!!editing()" />
          </label>
          @if (errors()['code']) {
            <span role="alert">{{ errors()['code'] }}</span>
          }
          <label class="grid gap-1">
            Department name
            <input [class]="field" formControlName="name" />
          </label>
          @if (errors()['name']) {
            <span role="alert">{{ errors()['name'] }}</span>
          }
          <label class="grid gap-1">
            Type
            <select [class]="field" formControlName="type">
              @for (t of types; track t) {
                <option [value]="t">{{ t }}</option>
              }
            </select>
          </label>
          <label class="grid gap-1">
            Specialty
            <input [class]="field" formControlName="specialty" />
          </label>
          <label class="grid gap-1">
            Cost centre
            <select [class]="field" formControlName="costCentreId">
              <option [ngValue]="null">None</option>
              @for (c of centres(); track c.id) {
                <option [ngValue]="c.id">{{ c.code }} {{ c.name }}</option>
              }
            </select>
          </label>
          @if (errors()['costCentreId']) {
            <span role="alert">{{ errors()['costCentreId'] }}</span>
          }
          @if (drawerError()) {
            <p role="alert">{{ drawerError() }}</p>
          }
        </form>
        <button drawer-actions type="submit" form="department" class="min-h-10 px-3">
          Save department
        </button>
      </arkaa-drawer>
    </section>
  `,
})
export class Departments {
  private readonly api = inject(OrganisationStructureApi);
  private readonly session = inject(ShellSession);
  protected readonly field = field;
  protected readonly types = DEPARTMENT_TYPES;
  protected readonly departments = signal<Department[]>([]);
  protected readonly centres = signal<CostCentre[]>([]);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal('');
  protected readonly errors = signal<FieldErrors>({});
  protected readonly editing = signal<Department | null>(null);
  protected readonly message = signal('');
  /** Typed reactive form for the drawer (frontend standard §§3 and 8). */
  protected readonly form = new FormGroup<DepartmentForm>({
    code: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true }),
    type: new FormControl<DepartmentInput['type']>('CLINICAL', { nonNullable: true }),
    specialty: new FormControl<string | null>(null),
    costCentreId: new FormControl<string | null>(null),
  });

  constructor() {
    void this.load();
  }

  protected centreName(id: string | null) {
    const centre = this.centres().find((c) => c.id === id);
    return centre ? `${centre.code} ${centre.name}` : '-';
  }

  protected edit(d: Department | null) {
    this.form.reset(
      d
        ? {
            code: d.code,
            name: d.name,
            type: d.type,
            specialty: d.specialty,
            costCentreId: d.costCentreId,
          }
        : emptyDepartment(),
    );
    this.editing.set(d);
    this.errors.set({});
    this.drawerError.set('');
    this.drawerOpen.set(true);
  }

  protected async save() {
    const value = this.value();
    const errors = validateDepartment(value);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    const current = this.editing();
    try {
      const saved = current
        ? await this.api.updateDepartment(current.id, value)
        : await this.api.addDepartment(this.facilityId(), value);
      this.drawerOpen.set(false);
      this.message.set(`Department ${saved.code} saved.`);
      await this.load();
    } catch (e) {
      const { fields, message } = structureErrors(e);
      this.errors.set(fields);
      this.drawerError.set(message);
    }
  }

  /** Form value with an empty specialty stored as no specialty. */
  private value(): DepartmentInput {
    const v = this.form.getRawValue();
    return { ...v, specialty: v.specialty?.trim() ? v.specialty : null };
  }

  private facilityId() {
    return this.session.facilities.current()?.id ?? '';
  }

  private async load() {
    const facilityId = this.facilityId();
    const [departments, centres] = await Promise.all([
      this.api.departments(facilityId),
      this.api.costCentres(facilityId),
    ]);
    this.departments.set(departments);
    this.centres.set(centres);
  }
}
