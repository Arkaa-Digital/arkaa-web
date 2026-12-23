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
} from '@angular/core';
import {
  IMPORT_TEMPLATE_HEADERS,
  type ImportPreview,
  PatientImportFileError,
  importTemplateCsv,
} from '@arkaa/core';
import {
  Button,
  DataTable,
  Drawer,
  Icon,
  KpiCard,
  Notice,
  Stepper,
  Toasts,
  download,
} from '@arkaa/ui';
import { PatientDirectoryStore } from '../data-access';
import {
  IMPORT_STEPS,
  PROBLEM_COLUMNS,
  type ProblemRow,
  checkImportFile,
  confirmText,
  fileLine,
  importButtonText,
  importResultText,
  problemRows,
  readyNotice,
  reportCsv,
  summaryTiles,
} from './import-patients';

/**
 * PAT-S07 Import patients per DOC-007 12d: template, upload, review and import for the selected
 * facility. Rows with errors or possible duplicates are never imported, and nothing is imported
 * without the explicit confirmation.
 */
@Component({
  selector: 'arkaa-import-patients',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DataTable, Drawer, Icon, KpiCard, Notice, Stepper],
  template: `
    <arkaa-drawer title="Import patients" [(open)]="open" (closed)="reset()">
      <div class="grid gap-4">
        <arkaa-stepper label="Import steps" [steps]="steps" [current]="step()" />
        @if (step() === 0) {
          <p class="m-0 text-body">
            Download the template, enter one patient per row and save it as a CSV file. First name,
            Gender and Primary mobile are required, with a date of birth (DD/MM/YYYY) or an age.
          </p>
          <p class="m-0 text-caption text-text-muted">Columns: {{ columns }}.</p>
          <p class="m-0 text-caption text-text-muted">
            Identity numbers (Aadhaar, passport, PAN) are not imported from files.
          </p>
        } @else if (step() === 1) {
          <p class="m-0 text-body">
            Choose the CSV file to import to {{ facility() }}. Up to 5,000 rows and 5 MB.
          </p>
          <input
            #picker
            type="file"
            class="hidden"
            accept=".csv,text/csv"
            aria-label="CSV file"
            (change)="choose(picker)"
          />
          <div>
            <button arkaaButton variant="secondary" type="button" (click)="picker.click()">
              <arkaa-icon name="upload" [size]="18" />Choose CSV file
            </button>
          </div>
          @if (fileError()) {
            <p role="alert" class="m-0 text-caption text-error">{{ fileError() }}</p>
          }
        } @else if (preview(); as p) {
          @if (step() === 2) {
            <div class="flex items-center gap-3 rounded-card border border-border px-4 py-3">
              <arkaa-icon name="checklist" class="shrink-0 text-text-muted" />
              <div class="min-w-0 flex-1">
                <p class="m-0 truncate font-semibold">{{ p.fileName }}</p>
                <p class="m-0 text-caption text-text-muted">{{ line() }}</p>
              </div>
              <button arkaaButton variant="quiet" type="button" (click)="replace()">
                Replace file
              </button>
            </div>
            <div class="grid grid-cols-3 gap-3">
              @for (tile of tiles(); track tile.label) {
                <arkaa-kpi-card
                  class="block [&>section]:h-full"
                  [label]="tile.label"
                  [value]="tile.value"
                  [tone]="tile.tone"
                />
              }
            </div>
            <arkaa-notice [title]="noticeTitle()">
              Rows with errors and possible duplicates are left out. Fix them in the file and import
              it again; duplicates are checked again each time.
            </arkaa-notice>
            @if (rows().length) {
              <h3 class="m-0 border-t border-border pt-4 text-body font-semibold">
                Rows not imported
              </h3>
              <arkaa-data-table
                label="Rows not imported"
                [columns]="problemColumns"
                [source]="source"
                [rowKey]="key"
                [rowLabel]="rowLabel"
                class="block [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap"
                [plain]="true"
                [flush]="true"
                [selectable]="false"
                [sortIcons]="true"
                [initialSort]="byRow"
                maxHeight="none"
              />
            }
            <p class="m-0 text-caption text-text-muted">
              The report shows row numbers and fields only, never values from existing patient
              records. Identity numbers (Aadhaar, passport, PAN) are not imported from files.
            </p>
            @if (p.ready.length) {
              <label class="flex items-start gap-3">
                <input
                  type="checkbox"
                  class="mt-0.5 size-4 accent-primary"
                  [checked]="confirmed()"
                  (change)="confirmed.set(!confirmed())"
                />
                <span class="text-body font-semibold">{{ confirmation() }}</span>
              </label>
            }
            <p class="m-0 text-caption text-text-muted">
              No OPD visit, bill or registration fee is created for imported patients. Every import
              is recorded in the audit log with the file name and row counts.
            </p>
          } @else {
            <p role="status" class="m-0 text-body">{{ resultText() }}</p>
            <p class="m-0 text-caption text-text-muted">
              Download the report to fix the rows that were not imported, then import that file.
            </p>
          }
        }
        @if (error()) {
          <p role="alert" class="m-0 text-caption text-error">{{ error() }}</p>
        }
      </div>

      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        class="max-sm:flex-1 max-sm:basis-0"
        (click)="open.set(false)"
      >
        {{ step() === 3 ? 'Done' : 'Cancel' }}
      </button>
      @if (step() === 0) {
        <button drawer-actions arkaaButton variant="secondary" type="button" (click)="template()">
          <arkaa-icon name="download" [size]="18" />Download template
        </button>
      }
      @if (step() === 0) {
        <button drawer-actions arkaaButton type="button" (click)="step.set(1)">Next</button>
      }
      @if (step() === 1) {
        <button drawer-actions arkaaButton variant="secondary" type="button" (click)="step.set(0)">
          Back
        </button>
      }
      @if (step() >= 2 && rows().length) {
        <button
          drawer-actions
          arkaaButton
          variant="secondary"
          type="button"
          class="max-sm:flex-1 max-sm:basis-0"
          (click)="report()"
        >
          Download report
        </button>
      }
      @if (step() === 2) {
        <button
          drawer-actions
          arkaaButton
          type="button"
          class="max-sm:order-last max-sm:w-full"
          [disabled]="!canImport()"
          (click)="importRows()"
        >
          {{ importLabel() }}
        </button>
      }
    </arkaa-drawer>
  `,
})
export class ImportPatientsDrawer {
  private readonly store = inject(PatientDirectoryStore);
  private readonly toasts = inject(Toasts);
  readonly open = model(false);
  readonly facility = input.required<string>();
  /** Emitted after patients were imported, so the list can reload. */
  readonly imported = output<void>();

  protected readonly steps = IMPORT_STEPS;
  protected readonly columns = IMPORT_TEMPLATE_HEADERS.join(', ');
  protected readonly problemColumns = PROBLEM_COLUMNS;
  protected readonly step = signal(0);
  protected readonly preview = signal<ImportPreview | null>(null);
  private readonly bytes = signal(0);
  protected readonly fileError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmed = signal(false);
  private readonly busy = signal(false);
  private readonly result = signal<{ imported: number; skipped: number } | null>(null);

  private readonly ready = computed(() => this.preview()?.ready.length ?? 0);
  protected readonly rows = computed(() => {
    const p = this.preview();
    return p ? problemRows(p) : [];
  });
  protected readonly tiles = computed(() => {
    const p = this.preview();
    return p ? summaryTiles(p) : [];
  });
  protected readonly line = computed(() => {
    const p = this.preview();
    return p ? fileLine(p, this.bytes(), this.facility()) : '';
  });
  protected readonly noticeTitle = computed(() => readyNotice(this.ready()));
  protected readonly confirmation = computed(() => confirmText(this.ready(), this.facility()));
  protected readonly importLabel = computed(() => importButtonText(this.ready()));
  protected readonly canImport = computed(
    () => this.ready() > 0 && this.confirmed() && !this.busy(),
  );
  protected readonly resultText = computed(() => {
    const r = this.result();
    return r ? importResultText(r, this.facility()) : '';
  });
  protected readonly byRow = { key: 'row', direction: 'asc' } as const;
  protected readonly key = (row: ProblemRow) => row.id;
  protected readonly rowLabel = (row: ProblemRow) => `Row ${row.row}`;
  protected readonly source = async () => ({ rows: this.rows(), nextCursor: null });

  constructor() {
    // A file checked for one facility is never imported to another: start again on a switch.
    effect(() => {
      this.facility();
      untracked(() => this.reset());
    });
  }

  protected reset(): void {
    this.step.set(0);
    this.preview.set(null);
    this.fileError.set(null);
    this.error.set(null);
    this.confirmed.set(false);
    this.result.set(null);
  }

  protected template(): void {
    download('patient-import-template.csv', importTemplateCsv(), 'text/csv');
  }

  protected report(): void {
    const p = this.preview();
    if (p) download(`${p.fileName.replace(/\.csv$/i, '')}-report.csv`, reportCsv(p), 'text/csv');
  }

  protected replace(): void {
    this.preview.set(null);
    this.confirmed.set(false);
    this.step.set(1);
  }

  protected async choose(picker: HTMLInputElement): Promise<void> {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    this.fileError.set(checkImportFile(file));
    if (this.fileError()) return;
    try {
      const preview = await this.store.previewImport(await file.text(), file.name);
      this.bytes.set(file.size);
      this.preview.set(preview);
      this.confirmed.set(false);
      this.step.set(2);
    } catch (e) {
      if (!(e instanceof PatientImportFileError)) throw e;
      this.fileError.set(e.message);
    }
  }

  protected async importRows(): Promise<void> {
    const p = this.preview();
    if (!p || !this.canImport()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const result = await this.store.importPatients(p);
      this.result.set(result);
      this.step.set(3);
      this.imported.emit();
      this.toasts.show('success', importResultText(result, this.facility()));
    } catch {
      this.error.set(
        'The import did not complete. Check the patients list; importing the file again skips patients already imported.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
