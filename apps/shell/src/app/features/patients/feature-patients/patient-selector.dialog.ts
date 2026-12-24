import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Button, DataTable, Dialog, FieldInput, Icon } from '@arkaa/ui';
import { PatientDirectoryStore } from '../data-access';
import {
  SELECTOR_SEARCH_TYPES,
  type SelectedPatient,
  type SelectorRow,
  type SelectorSearchType,
  findPatients,
  matchText,
  selectLabel,
  selectorColumns,
  selectorRow,
} from './patient-selector';

/**
 * PAT-S09 Select patient per DOC-007 12e: the shared lookup that OPD, billing and pharmacy open.
 * Nobody is listed until something is typed; restricted records are never listed; mobile numbers
 * are masked and dues are shown only to staff who can view bills.
 */
@Component({
  selector: 'arkaa-patient-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DataTable, Dialog, FieldInput, Icon],
  template: `
    <arkaa-dialog title="Select patient" [(open)]="open" (closed)="reset()">
      <div class="flex flex-wrap gap-2 border-b border-border px-4 py-3 sm:flex-nowrap">
        <select
          arkaaInput
          aria-label="Search by"
          class="w-auto!"
          [value]="type()"
          (change)="search($any($event.target).value, text())"
        >
          @for (t of types; track t.code) {
            <option [value]="t.code">{{ t.label }}</option>
          }
        </select>
        <input
          arkaaInput
          type="search"
          aria-label="Search patients"
          placeholder="Search by mobile, UHID or name"
          autocomplete="off"
          class="sm:max-w-[260px]"
          [value]="text()"
          (input)="search(type(), $any($event.target).value)"
        />
      </div>
      <p class="mx-4 my-2 text-dense text-text-muted" aria-live="polite">{{ meta() }}</p>
      @if (rows().length) {
        <arkaa-data-table
          class="block px-4 [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap"
          label="Matching patients"
          [columns]="columns()"
          [source]="source"
          [rowKey]="key"
          [rowLabel]="name"
          [plain]="true"
          [flush]="true"
          [single]="true"
          [sortIcons]="true"
          [initialSort]="byLastVisit"
          maxHeight="none"
          (selectionChange)="chosen.set($event[0] ?? null)"
          (open)="choose($event)"
        />
      }
      <p class="mx-4 my-2 text-dense text-text-muted">
        Restricted patients are not listed; staff with the restricted-records permission find them
        by the full UHID. Dues are shown only to staff who can view bills.
      </p>
      @if (canRegister()) {
        <button dialog-actions arkaaButton variant="quiet" type="button" (click)="register()">
          <arkaa-icon name="add" [size]="18" />Register new patient
        </button>
      }
      <span dialog-actions class="flex-1" aria-hidden="true"></span>
      <button
        dialog-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="open.set(false)"
      >
        Cancel
      </button>
      <button
        dialog-actions
        arkaaButton
        type="button"
        class="max-sm:basis-full"
        [disabled]="!chosen()"
        (click)="confirm()"
      >
        {{ selectText() }}
      </button>
    </arkaa-dialog>
  `,
})
export class PatientSelectorDialog {
  private readonly store = inject(PatientDirectoryStore);
  private readonly table = viewChild(DataTable);
  readonly open = model(false);
  readonly facility = input.required<string>();
  /** Staff who can view bills see dues (billing view permission). */
  readonly canViewDues = input(false);
  /** Offers "Register new patient" (PAT.PATIENT.CREATE). */
  readonly canRegister = input(false);
  /** Identifiers and name only; hosts read anything else under their own permissions. */
  readonly selected = output<SelectedPatient>();
  readonly registerNew = output<void>();

  protected readonly types = SELECTOR_SEARCH_TYPES;
  protected readonly type = signal<SelectorSearchType>('ALL');
  protected readonly text = signal('');
  protected readonly chosen = signal<SelectorRow | null>(null);
  private readonly matches = computed(() =>
    findPatients(this.store.entities(), this.type(), this.text()),
  );
  protected readonly rows = computed(() => this.matches().map((p) => selectorRow(p)));
  protected readonly columns = computed(() => selectorColumns(this.canViewDues()));
  protected readonly meta = computed(() =>
    matchText(this.matches().length, this.text(), this.facility()),
  );
  protected readonly selectText = computed(() => selectLabel(this.chosen()));
  protected readonly byLastVisit = { key: 'lastVisit', direction: 'desc' } as const;
  protected readonly key = (row: SelectorRow) => row.id;
  protected readonly name = (row: SelectorRow) => row.name;
  protected readonly source = async () => ({ rows: this.rows(), nextCursor: null });

  constructor() {
    effect(() => {
      if (this.open() && untracked(() => this.store.entities().length) === 0)
        void this.store.load();
    });
    effect(() => {
      this.rows();
      untracked(() => this.table()?.reload());
    });
  }

  protected search(type: SelectorSearchType, text: string): void {
    this.type.set(type);
    this.text.set(text);
    this.chosen.set(null);
  }

  protected choose(row: SelectorRow): void {
    this.chosen.set(row);
    this.confirm();
  }

  protected confirm(): void {
    const id = this.chosen()?.id;
    const patient = this.matches().find((p) => p.id === id);
    if (!patient) return;
    this.selected.emit({ id: patient.id, uhid: patient.uhid, name: selectorRow(patient).name });
    this.open.set(false);
  }

  protected register(): void {
    this.open.set(false);
    this.registerNew.emit();
  }

  protected reset(): void {
    this.type.set('ALL');
    this.text.set('');
    this.chosen.set(null);
  }
}
