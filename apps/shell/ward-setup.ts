import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { map, type Observable } from 'rxjs';
import {
  BED_CLASSES,
  type Bed,
  type BedInput,
  type BedState,
  canSetBedState,
  type Department,
  type FieldErrors,
  GENDER_RULES,
  OrganisationStructureApi,
  type Room,
  type RoomInput,
  ShellSession,
  validateBed,
  validateRoom,
  validateWard,
  type Ward,
  type WardInput,
  type WardNode,
  WARD_TYPES,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';
import { structureErrors } from './departments';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

/** What the drawer is editing; `id` is set when an existing record is changed. */
export type WardForm =
  | { kind: 'ward'; id: string | null }
  | { kind: 'room'; id: string | null; wardId: string }
  | { kind: 'bed'; id: string | null; wardId: string }
  | { kind: 'state'; bed: Bed; state: 'BLOCKED' | 'MAINTENANCE' };

type Controls<T> = { [K in keyof T]: FormControl<T[K]> };
const text = (value = '') => new FormControl(value, { nonNullable: true });
const optional = () => new FormControl<string | null>(null);
const choice = <T>(value: T) => new FormControl<T>(value, { nonNullable: true });
/** Raw form value as a signal, so computed state follows the typed form. */
const valueOf = <T>(group: FormGroup & { getRawValue(): T; valueChanges: Observable<unknown> }) =>
  toSignal(group.valueChanges.pipe(map(() => group.getRawValue())), {
    initialValue: group.getRawValue(),
  });

const TITLES: Record<WardForm['kind'], string> = {
  ward: 'ward',
  room: 'room',
  bed: 'bed',
  state: 'bed status',
};

const newWard = (): WardInput => ({
  code: '',
  name: '',
  type: 'GENERAL',
  genderRule: 'ANY',
  departmentId: null,
  floor: null,
  nursingStation: null,
});

/** TEN-S04 ward, room and bed setup of the current facility (BR-TEN-06 for bed status). */
@Component({
  selector: 'arkaa-ward-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Drawer, NgTemplateOutlet, ReactiveFormsModule],
  template: `
    <section class="grid max-w-5xl gap-6 p-6">
      <div class="flex items-center gap-4">
        <h1 class="text-page font-semibold">Wards and beds</h1>
        <button type="button" class="ml-auto min-h-10 px-3" (click)="addWard()">Add ward</button>
      </div>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <p>Bed status otherwise follows admissions. Deactivation available later.</p>
      @for (node of tree(); track node.ward.id) {
        <article
          class="grid gap-2 rounded border border-border p-4"
          [attr.aria-label]="node.ward.name"
        >
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="font-semibold">{{ node.ward.code }} {{ node.ward.name }}</h2>
            <span>{{ node.ward.type }}, {{ node.ward.genderRule }}</span>
            <span class="ml-auto flex gap-2">
              <button type="button" (click)="editWard(node.ward)">Edit ward</button>
              <button type="button" (click)="addRoom(node.ward.id)">Add room</button>
              <button type="button" (click)="addBed(node.ward.id)">Add bed</button>
            </span>
          </div>
          <ul class="grid gap-2 pl-4">
            @for (r of node.rooms; track r.room.id) {
              <li>
                Room {{ r.room.roomNo }} ({{ r.room.roomClass
                }}{{ r.room.isolation ? ', isolation' : '' }})
                <button type="button" (click)="editRoom(r.room)">Edit room</button>
                <ul class="grid gap-1 pl-4">
                  @for (b of r.beds; track b.id) {
                    <ng-container
                      *ngTemplateOutlet="bedRow; context: { $implicit: b }"
                    ></ng-container>
                  }
                </ul>
              </li>
            }
            @for (b of node.beds; track b.id) {
              <ng-container *ngTemplateOutlet="bedRow; context: { $implicit: b }"></ng-container>
            }
          </ul>
        </article>
      } @empty {
        <p>No wards yet</p>
      }
      <ng-template #bedRow let-b>
        <li class="flex flex-wrap items-center gap-2" [attr.aria-label]="'Bed ' + b.bedNo">
          <span>Bed {{ b.bedNo }} ({{ b.bedClass }})</span>
          <span>{{ b.state }}{{ b.blockedReason ? ': ' + b.blockedReason : '' }}</span>
          <button type="button" (click)="editBed(b)">Edit bed</button>
          @if (canSet(b, 'BLOCKED')) {
            <button type="button" (click)="changeState(b, 'BLOCKED')">Block</button>
          }
          @if (canSet(b, 'MAINTENANCE')) {
            <button type="button" (click)="changeState(b, 'MAINTENANCE')">Maintenance</button>
          }
          @if (canSet(b, 'ACTIVE')) {
            <button type="button" (click)="activate(b)">Return to active</button>
          }
        </li>
      </ng-template>
      <arkaa-drawer [title]="title()" [(open)]="drawerOpen">
        <form id="ward-form" class="grid gap-3" (ngSubmit)="save()" [formGroup]="activeGroup()">
          @switch (form()?.kind) {
            @case ('ward') {
              <label class="grid gap-1">
                Ward code
                <input [class]="field" formControlName="code" [readOnly]="editing()" />
              </label>
              <label class="grid gap-1">
                Ward name
                <input [class]="field" formControlName="name" />
              </label>
              <label class="grid gap-1">
                Ward type
                <select [class]="field" formControlName="type">
                  @for (t of wardTypes; track t) {
                    <option [value]="t">{{ t }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Gender rule
                <select [class]="field" formControlName="genderRule">
                  @for (g of genderRules; track g) {
                    <option [value]="g">{{ g }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Department
                <select [class]="field" formControlName="departmentId">
                  <option [ngValue]="null">None</option>
                  @for (d of departments(); track d.id) {
                    <option [ngValue]="d.id">{{ d.code }} {{ d.name }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Floor
                <input [class]="field" formControlName="floor" />
              </label>
            }
            @case ('room') {
              <label class="grid gap-1">
                Room number
                <input [class]="field" formControlName="roomNo" [readOnly]="editing()" />
              </label>
              <label class="grid gap-1">
                Room category
                <select [class]="field" formControlName="roomClass">
                  @for (c of bedClasses; track c) {
                    <option [value]="c">{{ c }}</option>
                  }
                </select>
              </label>
              <label class="flex items-center gap-2">
                <input type="checkbox" formControlName="isolation" />
                Isolation room
              </label>
            }
            @case ('bed') {
              <label class="grid gap-1">
                Bed number
                <input [class]="field" formControlName="bedNo" [readOnly]="editing()" />
              </label>
              <label class="grid gap-1">
                Bed class (tariff)
                <select [class]="field" formControlName="bedClass">
                  @for (c of bedClasses; track c) {
                    <option [value]="c">{{ c }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Room
                <select [class]="field" formControlName="roomId">
                  <option [ngValue]="null">No room</option>
                  @for (r of wardRooms(); track r.id) {
                    <option [ngValue]="r.id">
                      {{ r.roomNo }}
                    </option>
                  }
                </select>
              </label>
            }
            @case ('state') {
              <label class="grid gap-1">
                Reason
                <input [class]="field" formControlName="reason" maxlength="200" />
              </label>
            }
          }
          @for (e of fieldErrors(); track e) {
            <span role="alert">{{ e }}</span>
          }
          @if (drawerError()) {
            <p role="alert">{{ drawerError() }}</p>
          }
        </form>
        <button drawer-actions type="submit" form="ward-form" class="min-h-10 px-3">Save</button>
      </arkaa-drawer>
    </section>
  `,
})
export class WardSetup {
  private readonly api = inject(OrganisationStructureApi);
  private readonly session = inject(ShellSession);
  protected readonly field = field;
  protected readonly wardTypes = WARD_TYPES;
  protected readonly genderRules = GENDER_RULES;
  protected readonly bedClasses = BED_CLASSES;
  protected readonly tree = signal<WardNode[]>([]);
  protected readonly departments = signal<Department[]>([]);
  protected readonly form = signal<WardForm | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal('');
  protected readonly errors = signal<FieldErrors>({});
  protected readonly message = signal('');
  /** Typed reactive forms for the drawer (frontend standard §§3 and 8). */
  protected readonly wardForm = new FormGroup<Controls<WardInput>>({
    code: text(),
    name: text(),
    type: choice<WardInput['type']>('GENERAL'),
    genderRule: choice<WardInput['genderRule']>('ANY'),
    departmentId: optional(),
    floor: optional(),
    nursingStation: optional(),
  });
  protected readonly roomForm = new FormGroup<Controls<RoomInput>>({
    roomNo: text(),
    roomClass: choice<RoomInput['roomClass']>('GENERAL'),
    isolation: choice(false),
  });
  protected readonly bedForm = new FormGroup<Controls<BedInput>>({
    bedNo: text(),
    bedClass: choice<BedInput['bedClass']>('GENERAL'),
    roomId: optional(),
  });
  protected readonly reasonForm = new FormGroup({ reason: text() });

  protected readonly title = computed(() => {
    const f = this.form();
    if (!f) return '';
    if (f.kind === 'state') return `${f.state === 'BLOCKED' ? 'Block' : 'Maintenance for'} bed`;
    return `${f.id ? 'Edit' : 'Add'} ${TITLES[f.kind]}`;
  });
  /** Codes and numbers are read-only once saved (BR-TEN-01). */
  protected readonly editing = computed(() => {
    const f = this.form();
    return !!f && f.kind !== 'state' && !!f.id;
  });
  protected readonly fieldErrors = computed(() =>
    Object.values(this.errors()).filter((e): e is string => !!e),
  );
  protected readonly ward = valueOf<WardInput>(this.wardForm);
  protected readonly room = valueOf<RoomInput>(this.roomForm);
  protected readonly bed = valueOf<BedInput>(this.bedForm);
  /** The form group bound to the drawer for the current kind. */
  protected readonly activeGroup = computed((): FormGroup => {
    const kind = this.form()?.kind;
    if (kind === 'room') return this.roomForm;
    if (kind === 'bed') return this.bedForm;
    if (kind === 'state') return this.reasonForm;
    return this.wardForm;
  });
  protected readonly wardRooms = computed(() => {
    const f = this.form();
    const node = f?.kind === 'bed' ? this.tree().find((n) => n.ward.id === f.wardId) : undefined;
    return node?.rooms.map((r) => r.room) ?? [];
  });

  constructor() {
    void this.load();
  }

  protected canSet(bed: Bed, to: BedState) {
    return canSetBedState(bed.state, to);
  }

  protected addWard() {
    this.wardForm.reset(newWard());
    this.open({ kind: 'ward', id: null });
  }
  protected editWard(w: Ward) {
    const { code, name, type, genderRule, departmentId, floor, nursingStation } = w;
    this.wardForm.reset({ code, name, type, genderRule, departmentId, floor, nursingStation });
    this.open({ kind: 'ward', id: w.id });
  }
  protected addRoom(wardId: string) {
    this.roomForm.reset({ roomNo: '', roomClass: 'GENERAL', isolation: false });
    this.open({ kind: 'room', id: null, wardId });
  }
  protected editRoom(r: Room) {
    this.roomForm.reset({ roomNo: r.roomNo, roomClass: r.roomClass, isolation: r.isolation });
    this.open({ kind: 'room', id: r.id, wardId: r.wardId });
  }
  protected addBed(wardId: string) {
    this.bedForm.reset({ bedNo: '', bedClass: 'GENERAL', roomId: null });
    this.open({ kind: 'bed', id: null, wardId });
  }
  protected editBed(b: Bed) {
    this.bedForm.reset({ bedNo: b.bedNo, bedClass: b.bedClass, roomId: b.roomId });
    this.open({ kind: 'bed', id: b.id, wardId: b.wardId });
  }
  /** BR-TEN-06: blocking or maintenance needs a reason, asked in the drawer. */
  protected changeState(bed: Bed, state: 'BLOCKED' | 'MAINTENANCE') {
    this.reasonForm.reset({ reason: '' });
    this.open({ kind: 'state', bed, state });
  }

  protected async activate(bed: Bed) {
    await this.run(() => this.api.setBedState(bed.id, 'ACTIVE'), `Bed ${bed.bedNo} is active.`);
  }

  protected async save() {
    const f = this.form();
    if (!f) return;
    const raw = this.wardForm.getRawValue();
    const ward: WardInput = { ...raw, floor: raw.floor?.trim() ? raw.floor : null };
    const room = this.roomForm.getRawValue();
    const bed = this.bedForm.getRawValue();
    const reason = this.reasonForm.getRawValue().reason;
    const errors = this.validate(f.kind, reason);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    const facilityId = this.session.facilities.current()?.id ?? '';
    const api = this.api;
    switch (f.kind) {
      case 'ward':
        return this.run(
          () => (f.id ? api.updateWard(f.id, ward) : api.addWard(facilityId, ward)),
          'Ward saved.',
        );
      case 'room':
        return this.run(
          () => (f.id ? api.updateRoom(f.id, room) : api.addRoom(f.wardId, room)),
          'Room saved.',
        );
      case 'bed':
        return this.run(
          () => (f.id ? api.updateBed(f.id, bed) : api.addBed(f.wardId, bed)),
          'Bed saved.',
        );
      case 'state':
        return this.run(
          () => api.setBedState(f.bed.id, f.state, reason),
          `Bed ${f.bed.bedNo} is ${f.state === 'BLOCKED' ? 'blocked' : 'under maintenance'}.`,
        );
    }
  }

  private validate(kind: WardForm['kind'], reason: string): FieldErrors {
    if (kind === 'ward') return validateWard(this.wardForm.getRawValue());
    if (kind === 'room') return validateRoom(this.roomForm.getRawValue());
    if (kind === 'bed') return validateBed(this.bedForm.getRawValue());
    return reason.trim() ? {} : { blockedReason: 'Enter a reason (up to 200 characters)' };
  }

  private open(form: WardForm) {
    this.form.set(form);
    this.errors.set({});
    this.drawerError.set('');
    this.drawerOpen.set(true);
  }

  private async run(change: () => Promise<unknown>, done: string) {
    try {
      await change();
      this.drawerOpen.set(false);
      this.message.set(done);
      await this.load();
    } catch (e) {
      const { fields, message } = structureErrors(e);
      this.errors.set(fields);
      this.drawerError.set(message);
      this.message.set(this.drawerOpen() ? '' : message);
    }
  }

  private async load() {
    const facilityId = this.session.facilities.current()?.id ?? '';
    const [tree, departments] = await Promise.all([
      this.api.wardTree(facilityId),
      this.api.departments(facilityId),
    ]);
    this.tree.set(tree);
    this.departments.set(departments);
  }
}
