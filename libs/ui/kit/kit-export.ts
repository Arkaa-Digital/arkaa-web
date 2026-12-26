import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { PageHeader } from '../primitives/page-header';
import { Switch } from '../primitives/switch';
import { Toaster } from '../primitives/toaster';
import {
  ExportAuditApi,
  type ExportRegistration,
  InMemoryExportAuditApi,
} from '../table/export-audit';
import type { ExportColumn, ExportPageQuery } from '../table/export-job';
import { ExportMenu } from '../table/export-menu';

interface Ward {
  code: string;
  name: string;
  beds: number;
  openedOn: string;
}

const WARDS: Ward[] = Array.from({ length: 1234 }, (_, i) => ({
  code: `W-${String(i + 1).padStart(4, '0')}`,
  name: i === 0 ? '=Ward with a formula-like name' : `Ward ${i + 1}`,
  beds: 10 + (i % 30),
  openedOn: `2026-${String((i % 12) + 1).padStart(2, '0')}-0${(i % 9) + 1}`,
}));

/** In-memory registration that counts, so the gallery shows each export being registered. */
@Injectable()
class CountedExportAudit extends InMemoryExportAuditApi {
  readonly count = signal(0);

  override async register(registration: ExportRegistration) {
    const answer = await super.register(registration);
    this.count.set(this.registered.length);
    return answer;
  }
}

/**
 * WEB-036 `/kit/export`: the Export menu over a synthetic list of 1,234 wards (no patient data),
 * with an in-memory audit registration and a slowed list so progress and Cancel can be seen.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-kit-export',
  imports: [PageHeader, ExportMenu, Switch, Toaster],
  providers: [CountedExportAudit, { provide: ExportAuditApi, useExisting: CountedExportAudit }],
  template: `
    <arkaa-page-header title="Export" />
    <section aria-labelledby="kit-export" class="grid max-w-[720px] gap-4">
      <h2 id="kit-export" class="m-0 text-section font-semibold">Wards (1,234 matching)</h2>
      <p class="m-0 text-body text-text-muted">
        50 rows on this page, 3 selected. Exports use the visible columns Code, Ward, Beds and
        Opened on.
      </p>
      <div class="flex flex-wrap items-center gap-4">
        <arkaa-export-menu
          [screen]="screen"
          [columns]="columns"
          fileName="wards"
          [query]="query"
          [pageRows]="page"
          [selectedRows]="selected"
          [source]="source"
          [total]="wards.length"
          [recordableFilters]="['status']"
          [permitted]="permitted()"
          align="start"
        />
        <span class="inline-flex items-center gap-2">
          <arkaa-switch label="Export permission" [(checked)]="permitted" />
          <span class="text-body" aria-hidden="true">Export permission</span>
        </span>
      </div>
      <p class="m-0 text-caption text-text-muted" aria-live="polite" data-testid="registered">
        Exports registered: {{ registered() }}
      </p>
    </section>
    <arkaa-toaster />
  `,
})
export class KitExport {
  private readonly audit = inject(CountedExportAudit);
  protected readonly wards = WARDS;
  protected readonly screen = {
    screenId: 'kit.export',
    moduleCode: 'ORG',
    entityType: 'Ward',
  };
  protected readonly columns: ExportColumn<Ward>[] = [
    { key: 'code', header: 'Code' },
    { key: 'name', header: 'Ward' },
    { key: 'beds', header: 'Beds', numeric: true },
    { key: 'openedOn', header: 'Opened on', format: 'date' },
  ];
  protected readonly query = {
    searchType: 'name',
    text: '',
    filters: { status: 'ACTIVE' },
    sort: null,
  };
  protected readonly page = WARDS.slice(0, 50);
  protected readonly selected = WARDS.slice(0, 3);
  protected readonly permitted = signal(true);
  protected readonly registered = this.audit.count;

  /** Pages of the synthetic list, 300 ms each so the progress can be watched. */
  protected readonly source = async (query: ExportPageQuery) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const from = Number(query.cursor ?? 0);
    const to = from + query.limit;
    return { rows: WARDS.slice(from, to), nextCursor: to < WARDS.length ? String(to) : null };
  };
}
