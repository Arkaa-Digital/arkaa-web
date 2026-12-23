import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  type Column,
  DataTable,
  FilterChips,
  type MenuItem,
  PageHeader,
  type TableQuery,
} from '@arkaa/ui';
import { PatientDirectoryStore } from '../data-access';
import {
  applyPatientChip,
  listablePatients,
  matchesPatient,
  patientChips,
  type PatientRow,
  patientRow,
  patientTone,
} from './patients-view';

/**
 * PAT-S01 Patients per DOC-007 12: find patients by name, UHID or mobile; mobile numbers masked;
 * restricted records are never listed.
 */
@Component({
  selector: 'arkaa-patients',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, FilterChips, PageHeader],
  template: `
    <arkaa-page-header
      title="Patients"
      description="Find, register and update patients of this facility."
      [crumbs]="crumbs"
    />
    <section class="rounded-card border border-border bg-surface">
      <div class="border-b border-border px-4 py-3">
        <arkaa-filter-chips
          label="Patients"
          [chips]="chips()"
          [selected]="chip()"
          (selectedChange)="filter($event)"
        />
      </div>
      <arkaa-data-table
        label="Patients"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="name"
        [searchTypes]="searchTypes"
        [rowActions]="rowActions"
        maxHeight="none"
      />
      <p class="m-0 border-t border-border px-4 py-3 text-caption text-text-muted">
        Mobile numbers are shown masked. Patients marked restricted are not listed; they are found
        by UHID by staff with the restricted-records permission.
      </p>
    </section>
  `,
})
export class PatientsPage {
  private readonly store = inject(PatientDirectoryStore);
  private readonly table = viewChild(DataTable);

  /** Entity state comes from the patient domain store, never held here. */
  private readonly patients = computed(() => listablePatients(this.store.entities()));
  protected readonly chip = signal('ALL');
  protected readonly chips = computed(() => patientChips(this.patients()));
  protected readonly crumbs = [{ label: 'Home', link: '/' }, { label: 'Patients' }];
  protected readonly key = (row: PatientRow) => row.id;
  protected readonly name = (row: PatientRow) => row.name;
  protected readonly columns: Column<PatientRow>[] = [
    { key: 'uhid', header: 'UHID' },
    { key: 'name', header: 'Name' },
    { key: 'ageSex', header: 'Age / Sex' },
    { key: 'mobile', header: 'Mobile' },
    { key: 'bloodGroup', header: 'Blood group' },
    { key: 'registered', header: 'Registered' },
    { key: 'status', header: 'Status', tone: (value) => patientTone(String(value)) },
    { key: 'flags', header: 'Flags', tone: (value) => patientTone(String(value)) },
  ];
  protected readonly searchTypes = [{ code: 'ALL', label: 'Name, UHID or mobile' }];
  protected readonly rowActions: MenuItem[] = [{ id: 'open', label: 'Open' }];
  /** Rows for the current chip and search text, newest registration first. */
  protected readonly source = async ({ text }: TableQuery) => {
    const now = new Date();
    const rows = applyPatientChip(this.patients(), this.chip(), now)
      .filter((p) => matchesPatient(p, text))
      .map((p) => patientRow(p, now));
    return { rows, nextCursor: null };
  };

  constructor() {
    void this.store.load().then(() => this.table()?.reload());
  }

  protected filter(chip: string): void {
    this.chip.set(chip || 'ALL');
    this.table()?.reload();
  }
}
