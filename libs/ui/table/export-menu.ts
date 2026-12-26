import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Button } from '../primitives/button';
import { Dialog } from '../primitives/dialog';
import { Menu } from '../primitives/menu';
import { Toasts } from '../primitives/toaster';
import { download } from './export';
import { ExportAuditApi, type ExportScope, type ExportScreen } from './export-audit';
import {
  EXPORT_TIME_ZONE,
  type ExportColumn,
  ExportNotStarted,
  type ExportRequest,
  type ExportResult,
  type ExportSource,
  runExport,
  workerBuilder,
} from './export-job';
import {
  exportChoice,
  exportMenuItems,
  exportPercent,
  exportProgress,
  exportedText,
} from './export-menu-items';
import type { TableQuery } from './table-query';

/** The export worker of this library, or null where workers are not available. */
export function exportWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('./export.worker', import.meta.url), { type: 'module' });
}

/**
 * Export of a list (standard 04 §7): Current page, Selected rows and All matching rows, each as
 * CSV or Excel. Shown only with the screen's export permission (`permitted`). "All matching"
 * shows progress with Cancel while it pages the list; the file downloads only after the export
 * was registered and every row arrived. Needs an `ExportAuditApi` provider.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-export-menu',
  imports: [Menu, Dialog, Button],
  template: `
    @if (permitted() && items().length) {
      <arkaa-menu
        label="Export"
        [chevron]="true"
        [items]="items()"
        [align]="align()"
        (selected)="choose($event)"
      />
    }
    <arkaa-dialog title="Exporting" size="narrow" [(open)]="running" (closed)="cancel()">
      <div class="grid gap-2 p-4">
        <p class="m-0 text-body" aria-live="polite">{{ progress() }}</p>
        <div
          role="progressbar"
          aria-label="Export progress"
          aria-valuemin="0"
          [attr.aria-valuemax]="expected()"
          [attr.aria-valuenow]="fetched()"
          class="h-2 overflow-hidden rounded-full bg-row-hover"
        >
          <div class="h-full bg-primary" [style.width.%]="percent()"></div>
        </div>
      </div>
      <div dialog-actions class="flex gap-2">
        <button arkaaButton variant="secondary" type="button" (click)="cancel()">Cancel</button>
      </div>
    </arkaa-dialog>
  `,
})
export class ExportMenu {
  readonly screen = input.required<ExportScreen>();
  /** Visible columns in their shown order. */
  readonly columns = input.required<ExportColumn<never>[]>();
  readonly fileName = input.required<string>();
  readonly query = input.required<Pick<TableQuery, 'searchType' | 'text' | 'filters' | 'sort'>>();
  readonly pageRows = input<readonly unknown[]>([]);
  readonly selectedRows = input<readonly unknown[]>([]);
  /** The list port for "All matching rows"; without it, or without `total`, it is not offered. */
  readonly source = input<ExportSource<unknown> | null>(null);
  readonly total = input<number | null>(null);
  readonly recordableFilters = input<readonly string[]>([]);
  readonly timeZone = input(EXPORT_TIME_ZONE);
  /** The screen's `<MODULE>.<THING>.EXPORT` permission; hidden without it. */
  readonly permitted = input(false);
  /** Side the menu opens to: the end of the toolbar by default. */
  readonly align = input<'start' | 'end'>('end');
  readonly exported = output<{ scope: ExportScope; rowCount: number }>();

  private readonly audit = inject(ExportAuditApi);
  private readonly toasts = inject(Toasts);
  private controller: AbortController | null = null;
  protected readonly running = signal(false);
  protected readonly fetched = signal(0);
  protected readonly expected = signal(0);
  protected readonly progress = computed(() => exportProgress(this.fetched(), this.expected()));
  protected readonly percent = computed(() => exportPercent(this.fetched(), this.expected()));
  protected readonly items = computed(() =>
    exportMenuItems({
      pageRows: this.pageRows().length,
      selectedRows: this.selectedRows().length,
      matching: this.source() ? this.total() : null,
    }),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller?.abort());
  }

  protected async choose(id: string) {
    const choice = exportChoice(id);
    if (!choice || this.controller || !this.permitted()) return;
    const all = choice.scope === 'ALL_MATCHING';
    const controller = new AbortController();
    this.controller = controller;
    this.fetched.set(0);
    this.expected.set(all ? (this.total() ?? 0) : 0);
    if (all) this.running.set(true);
    let result: ExportResult | null = null;
    try {
      const request: ExportRequest<unknown> = {
        screen: this.screen(),
        scope: choice.scope,
        format: choice.format,
        columns: this.columns() as ExportColumn<unknown>[],
        query: this.query(),
        audit: this.audit,
        signal: controller.signal,
        fileName: this.fileName(),
        timeZone: this.timeZone(),
        recordableFilters: this.recordableFilters(),
        build: workerBuilder(exportWorker),
        onProgress: (fetched, expected) => {
          this.fetched.set(fetched);
          this.expected.set(expected);
        },
      };
      const source = this.source();
      const total = this.total();
      if (all && source) request.source = source;
      if (all && total !== null) request.expectedRowCount = total;
      if (!all)
        request.rows = [...(choice.scope === 'PAGE' ? this.pageRows() : this.selectedRows())];
      result = await runExport(request);
    } catch (error) {
      if (!controller.signal.aborted) {
        // A registration refused or failed reads the same (UI foundation spec, AC 6): nothing
        // about the permission or the service is revealed.
        this.toasts.show(
          'error',
          error instanceof ExportNotStarted
            ? 'Export could not start. Try again.'
            : 'Could not export. Try again.',
        );
      }
    } finally {
      this.controller = null;
      this.running.set(false);
    }
    if (!result) return;
    if (result.status === 'done') {
      download(result.file.name, result.file.data, result.file.type);
      this.toasts.show('success', exportedText(result.rowCount));
      this.exported.emit({ scope: choice.scope, rowCount: result.rowCount });
    } else if (result.status === 'too-many') {
      this.toasts.show('warning', 'More than 50,000 rows match. Narrow the filters to export.');
    } else {
      this.toasts.show('info', 'Export cancelled. Nothing was downloaded.');
    }
  }

  protected cancel() {
    this.controller?.abort();
    this.running.set(false);
  }
}
