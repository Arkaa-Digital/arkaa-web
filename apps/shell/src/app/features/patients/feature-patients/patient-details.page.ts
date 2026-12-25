import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  PatientDirectoryApi,
  PatientDocumentError,
  PatientDocumentsApi,
  type PatientDocument,
  type PatientDocumentErrorCode,
  type PatientDocumentRequest,
  type PatientDocumentType,
  type PatientSummary,
  ShellSession,
} from '@arkaa/core';
import { DataTable, Menu, PageHeader, Tabs, type Column } from '@arkaa/ui';
import { PatientBanner } from './patient-banner';
import { canPrintDocuments, patientDetails, printMenu } from './patient-details';
import { documentErrorText, printedRows, type PrintedRow } from './reprint-document';
import { ReprintDocumentDialog } from './reprint-document.dialog';

/**
 * PAT-S01 patient details per DOC-007 12c: identity and contact with the mobile number masked, and
 * clinical flags, under the shared patient banner (PAT-S02, 12f). Restricted records are not returned and show as not found.
 */
@Component({
  selector: 'arkaa-patient-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, Menu, PageHeader, PatientBanner, ReprintDocumentDialog, Tabs],
  template: `
    @if (loaded()) {
      @if (details(); as d) {
        <!-- 12f/12h: breadcrumbs, then the banner, which carries the name. -->
        <arkaa-page-header [title]="d.name" [titleHidden]="true" [crumbs]="crumbs()" />
        @if (patient(); as p) {
          <arkaa-patient-banner [patient]="p" />
        }
        <!-- 12f/12h: the record's actions end the tab row; at phone width they sit below the tabs. -->
        <div class="flex flex-wrap items-center gap-2">
          <arkaa-tabs
            class="w-full min-w-0 sm:w-auto sm:flex-1"
            label="Patient record"
            [tabs]="tabs"
            [(selected)]="tab"
          />
          @if (canPrint()) {
            <arkaa-menu
              label="More actions"
              align="end"
              [chevron]="true"
              [items]="printActions()"
              (selected)="print($any($event))"
            />
          }
        </div>
        @if (printError(); as message) {
          <p class="m-0 mt-4 text-caption text-error" role="alert">{{ message }}</p>
        }
        @if (tab() === 'documents') {
          <section class="mt-4 rounded-card border border-border bg-surface">
            <h2 class="m-0 border-b border-border px-4 py-3 text-section font-semibold">
              Printed documents
            </h2>
            @if (rows().length) {
              <!-- A new list after each print replaces the table; it does not watch its source. -->
              @for (source of [documentSource()]; track source) {
                <arkaa-data-table
                  label="Printed documents"
                  [columns]="documentColumns"
                  [source]="source"
                  [rowKey]="rowKey"
                  [rowLabel]="rowLabel"
                  [plain]="true"
                  [flush]="true"
                  [selectable]="false"
                  maxHeight="none"
                />
              }
            } @else {
              <p class="m-0 p-4 text-body text-text-muted">Nothing has been printed yet.</p>
            }
            <p class="m-0 px-4 pb-4 pt-2 text-caption text-text-muted">
              Every print and reprint is recorded in the audit log. Reprints are free.
            </p>
          </section>
        } @else {
          <div class="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
            <section class="rounded-card border border-border bg-surface">
              <h2 class="m-0 border-b border-border px-4 py-3 text-section font-semibold">
                Identity and contact
              </h2>
              <dl class="m-0 grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
                @for (item of d.identity; track item.label) {
                  <div>
                    <dt class="text-caption text-text-muted">{{ item.label }}</dt>
                    <dd class="m-0 text-body">{{ item.value }}</dd>
                  </div>
                }
              </dl>
            </section>
            <section class="rounded-card border border-border bg-surface">
              <h2 class="m-0 border-b border-border px-4 py-3 text-section font-semibold">
                Clinical flags
              </h2>
              <dl class="m-0 grid gap-y-4 p-4">
                @for (item of d.clinical; track item.label) {
                  <div>
                    <dt class="text-caption text-text-muted">{{ item.label }}</dt>
                    <dd class="m-0 text-body">{{ item.value }}</dd>
                  </div>
                }
              </dl>
              <p class="m-0 px-4 pb-4 text-caption text-text-muted">
                Identity numbers are always shown masked; the full number is never displayed or sent
                to the browser.
              </p>
            </section>
          </div>
        }
        @if (reprintType(); as type) {
          <arkaa-reprint-document-dialog
            [name]="d.name"
            [uhid]="patient()?.uhid ?? ''"
            [printed]="printed()"
            [documentType]="type"
            [busy]="busy()"
            [refusal]="refusal()"
            [(open)]="reprintOpen"
            (confirmed)="issue($event)"
          />
        }
      } @else {
        <arkaa-page-header
          title="Patient not found"
          description="This patient does not exist or is not listed for your role."
          [crumbs]="notFoundCrumbs"
        />
      }
    }
  `,
})
export class PatientDetailsPage {
  private readonly api = inject(PatientDirectoryApi);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly patient = signal<PatientSummary | null>(null);
  protected readonly loaded = signal(false);
  protected readonly details = computed(() => {
    const p = this.patient();
    return p ? patientDetails(p) : null;
  });
  private readonly documents = inject(PatientDocumentsApi);
  /** Visits, bills and history arrive with their own stories. */
  protected readonly tabs = [
    { id: 'details', label: 'Details' },
    { id: 'documents', label: 'Printed documents' },
  ];
  protected readonly tab = signal('details');
  protected readonly busy = signal(false);
  private readonly session = inject(ShellSession);
  /** Printing and reprinting need PAT.CARD.PRINT (AC-PAT1-05); without it the actions are not shown. */
  protected readonly canPrint = computed(() => canPrintDocuments(this.session.permissions()));
  /** Disabled while a print is on its way, so one click issues one document. */
  protected readonly printActions = computed(() => printMenu(this.busy(), this.printed()));
  protected readonly printed = signal<PatientDocument[]>([]);
  protected readonly rows = computed(() => printedRows(this.printed(), new Map()));
  protected readonly documentSource = computed(() => {
    const rows = this.rows();
    return async () => ({ rows, nextCursor: null });
  });
  protected readonly documentColumns: Column<PrintedRow>[] = [
    { key: 'printed', header: 'Printed' },
    { key: 'document', header: 'Document' },
    { key: 'print', header: 'Print' },
    { key: 'printedBy', header: 'Printed by' },
    { key: 'reason', header: 'Reason' },
  ];
  protected readonly rowKey = (row: PrintedRow) => row.id;
  protected readonly rowLabel = (row: PrintedRow) => `${row.document}, ${row.print}`;
  protected readonly reprintType = signal<PatientDocumentType | null>(null);
  protected readonly reprintOpen = signal(false);
  protected readonly refusal = signal<PatientDocumentErrorCode | null>(null);
  protected readonly printError = signal<string | null>(null);
  protected readonly notFoundCrumbs = [
    { label: 'Home', link: '/' },
    { label: 'Patients', link: '/patients' },
  ];
  protected readonly crumbs = computed(() => [
    ...this.notFoundCrumbs,
    { label: this.details()?.name ?? '' },
  ]);

  constructor() {
    void this.api.get(this.id).then((p) => {
      this.patient.set(p);
      this.loaded.set(true);
      if (p) void this.loadPrinted();
    });
  }

  private async loadPrinted(): Promise<void> {
    try {
      this.printed.set(await this.documents.list(this.id));
    } catch (e) {
      // The list is unknown; a first print may then be answered as a reprint (handled in issue).
      // Without the read permission the tab stays empty; nothing else is shown.
      if (!(e instanceof PatientDocumentError)) throw e;
    }
  }

  /** The first print goes straight out; any later one is a reprint that needs a reason. */
  protected print(type: PatientDocumentType): void {
    if (this.busy()) return;
    this.printError.set(null);
    this.refusal.set(null);
    if (this.printed().some((d) => d.documentType === type)) {
      this.reprintType.set(type);
      this.reprintOpen.set(true);
      return;
    }
    void this.issue({ documentType: type });
  }

  protected async issue(request: PatientDocumentRequest): Promise<void> {
    this.busy.set(true);
    try {
      const issued = await this.documents.issue(this.id, request);
      this.reprintOpen.set(false);
      if (issued.downloadUrl) window.open(issued.downloadUrl, '_blank', 'noopener');
      await this.loadPrinted();
    } catch (e) {
      if (!(e instanceof PatientDocumentError)) throw e;
      if (e.code === 'already-issued' || e.code === 'no-download') {
        // A document was issued: show it in the list instead of asking for a retry.
        this.reprintOpen.set(false);
        this.printError.set(documentErrorText(e.code));
        await this.loadPrinted();
      } else if (e.code === 'reason-required' && !this.reprintOpen()) {
        // The list had not loaded, so this went out as a first print: ask for the reason now.
        await this.loadPrinted();
        this.reprintType.set(request.documentType);
        this.reprintOpen.set(true);
      } else if (this.reprintOpen()) this.refusal.set(e.code);
      else this.printError.set(documentErrorText(e.code));
    } finally {
      this.busy.set(false);
    }
  }
}
