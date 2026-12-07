import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
  | { kind: 'ward'; id: string | null; value: WardInput }
  | { kind: 'room'; id: string | null; wardId: string; value: RoomInput }
  | { kind: 'bed'; id: string | null; wardId: string; value: BedInput }
  | { kind: 'state'; bed: Bed; state: 'BLOCKED' | 'MAINTENANCE'; reason: string };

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
  imports: [Drawer, NgTemplateOutlet],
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
        <form id="ward-form" class="grid gap-3" (submit)="$event.preventDefault(); save()">
          @switch (form()?.kind) {
            @case ('ward') {
              <label class="grid gap-1">
                Ward code
                <input
                  [class]="field"
                  [value]="ward().code"
                  [readOnly]="editing()"
                  (input)="patch({ code: $any($event.target).value })"
                />
              </label>
              <label class="grid gap-1">
                Ward name
                <input
                  [class]="field"
                  [value]="ward().name"
                  (input)="patch({ name: $any($event.target).value })"
                />
              </label>
              <label class="grid gap-1">
                Ward type
                <select [class]="field" (change)="patch({ type: $any($event.target).value })">
                  @for (t of wardTypes; track t) {
                    <option [value]="t" [selected]="t === ward().type">{{ t }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Gender rule
                <select [class]="field" (change)="patch({ genderRule: $any($event.target).value })">
                  @for (g of genderRules; track g) {
                    <option [value]="g" [selected]="g === ward().genderRule">{{ g }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Department
                <select
                  [class]="field"
                  (change)="patch({ departmentId: $any($event.target).value || null })"
                >
                  <option value="" [selected]="!ward().departmentId">None</option>
                  @for (d of departments(); track d.id) {
                    <option [value]="d.id" [selected]="d.id === ward().departmentId">
                      {{ d.code }} {{ d.name }}
                    </option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Floor
                <input
                  [class]="field"
                  [value]="ward().floor ?? ''"
                  (input)="patch({ floor: $any($event.target).value || null })"
                />
              </label>
            }
            @case ('room') {
              <label class="grid gap-1">
                Room number
                <input
                  [class]="field"
                  [value]="room().roomNo"
                  [readOnly]="editing()"
                  (input)="patch({ roomNo: $any($event.target).value })"
                />
              </label>
              <label class="grid gap-1">
                Room category
                <select [class]="field" (change)="patch({ roomClass: $any($event.target).value })">
                  @for (c of bedClasses; track c) {
                    <option [value]="c" [selected]="c === room().roomClass">{{ c }}</option>
                  }
                </select>
              </label>
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  [checked]="room().isolation"
                  (change)="patch({ isolation: $any($event.target).checked })"
                />
                Isolation room
              </label>
            }
            @case ('bed') {
              <label class="grid gap-1">
                Bed number
                <input
                  [class]="field"
                  [value]="bed().bedNo"
                  [readOnly]="editing()"
                  (input)="patch({ bedNo: $any($event.target).value })"
                />
              </label>
              <label class="grid gap-1">
                Bed class (tariff)
                <select [class]="field" (change)="patch({ bedClass: $any($event.target).value })">
                  @for (c of bedClasses; track c) {
                    <option [value]="c" [selected]="c === bed().bedClass">{{ c }}</option>
                  }
                </select>
              </label>
              <label class="grid gap-1">
                Room
                <select
                  [class]="field"
                  (change)="patch({ roomId: $any($event.target).value || null })"
                >
                  <option value="" [selected]="!bed().roomId">No room</option>
                  @for (r of wardRooms(); track r.id) {
                    <option [value]="r.id" [selected]="r.id === bed().roomId">
                      {{ r.roomNo }}
                    </option>
                  }
                </select>
              </label>
            }
            @case ('state') {
              <label class="grid gap-1">
                Reason
                <input
                  [class]="field"
                  maxlength="200"
                  (input)="patch({ reason: $any($event.target).value })"
                />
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
  protected readonly ward = computed(() => this.valueOf('ward') ?? newWard());
  protected readonly room = computed(
    () => this.valueOf('room') ?? { roomNo: '', roomClass: 'GENERAL', isolation: false },
  );
  protected readonly bed = computed(
    () => this.valueOf('bed') ?? { bedNo: '', bedClass: 'GENERAL', roomId: null },
  );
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
    this.open({ kind: 'ward', id: null, value: newWard() });
  }
  protected editWard(w: Ward) {
    this.open({ kind: 'ward', id: w.id, value: { ...w } });
  }
  protected addRoom(wardId: string) {
    const value: RoomInput = { roomNo: '', roomClass: 'GENERAL', isolation: false };
    this.open({ kind: 'room', id: null, wardId, value });
  }
  protected editRoom(r: Room) {
    this.open({ kind: 'room', id: r.id, wardId: r.wardId, value: { ...r } });
  }
  protected addBed(wardId: string) {
    const value: BedInput = { bedNo: '', bedClass: 'GENERAL', roomId: null };
    this.open({ kind: 'bed', id: null, wardId, value });
  }
  protected editBed(b: Bed) {
    this.open({ kind: 'bed', id: b.id, wardId: b.wardId, value: { ...b } });
  }
  /** BR-TEN-06: blocking or maintenance needs a reason, asked in the drawer. */
  protected changeState(bed: Bed, state: 'BLOCKED' | 'MAINTENANCE') {
    this.open({ kind: 'state', bed, state, reason: '' });
  }

  protected async activate(bed: Bed) {
    await this.run(() => this.api.setBedState(bed.id, 'ACTIVE'), `Bed ${bed.bedNo} is active.`);
  }

  /** Applies a change to the value being edited (or the reason of a status change). */
  protected patch(change: Record<string, unknown>) {
    this.form.update((f) => {
      if (!f) return f;
      if (f.kind === 'state') return { ...f, reason: String(change['reason'] ?? f.reason) };
      return { ...f, value: { ...f.value, ...change } } as WardForm;
    });
  }

  protected async save() {
    const f = this.form();
    if (!f) return;
    const errors = this.validate(f);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    const facilityId = this.session.facilities.current()?.id ?? '';
    const api = this.api;
    switch (f.kind) {
      case 'ward':
        return this.run(
          () => (f.id ? api.updateWard(f.id, f.value) : api.addWard(facilityId, f.value)),
          'Ward saved.',
        );
      case 'room':
        return this.run(
          () => (f.id ? api.updateRoom(f.id, f.value) : api.addRoom(f.wardId, f.value)),
          'Room saved.',
        );
      case 'bed':
        return this.run(
          () => (f.id ? api.updateBed(f.id, f.value) : api.addBed(f.wardId, f.value)),
          'Bed saved.',
        );
      case 'state':
        return this.run(
          () => api.setBedState(f.bed.id, f.state, f.reason),
          `Bed ${f.bed.bedNo} is ${f.state === 'BLOCKED' ? 'blocked' : 'under maintenance'}.`,
        );
    }
  }

  private validate(f: WardForm): FieldErrors {
    if (f.kind === 'ward') return validateWard(f.value);
    if (f.kind === 'room') return validateRoom(f.value);
    if (f.kind === 'bed') return validateBed(f.value);
    return f.reason.trim() ? {} : { blockedReason: 'Enter a reason (up to 200 characters)' };
  }

  private valueOf<K extends 'ward' | 'room' | 'bed'>(kind: K) {
    const f = this.form();
    return f?.kind === kind ? (f.value as Extract<WardForm, { kind: K }>['value']) : null;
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
