import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { type Column, download, toCsv, toXlsx } from './export';

export interface Option {
  code: string;
  label: string;
}

export interface TableFilter {
  key: string;
  label: string;
  options: Option[];
}

export interface TableQuery {
  searchType: string;
  text: string;
  filters: Record<string, string>;
  cursor: string | null;
}

export interface TablePage<T> {
  rows: T[];
  nextCursor: string | null;
}

export type TableSource<T> = (query: TableQuery) => Promise<TablePage<T>>;

/**
 * Server-driven list: search type + debounced search, filters, multi-select, cursor "load more",
 * CSV/XLSX export of selected (or all loaded) rows, and keyboard use:
 * "/" focuses search, arrow keys move between rows, Space selects, Enter opens.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-data-table',
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    <div class="grid gap-3">
      <div class="flex flex-wrap items-end gap-2" role="search">
        <label class="grid gap-1 text-caption font-medium">
          Search by
          <select
            class="min-h-10 rounded border border-border bg-surface px-2"
            (change)="searchType.set($any($event.target).value)"
          >
            @for (type of searchTypes(); track type.code) {
              <option [value]="type.code">{{ type.label }}</option>
            }
          </select>
        </label>
        <label class="grid gap-1 text-caption font-medium">
          Search
          <input
            #search
            type="search"
            class="min-h-10 rounded border border-border bg-surface px-2"
            placeholder="Press / to search"
            (input)="typed($any($event.target).value)"
          />
        </label>
        @for (filter of filters(); track filter.key) {
          <label class="grid gap-1 text-caption font-medium">
            {{ filter.label }}
            <select
              class="min-h-10 rounded border border-border bg-surface px-2"
              (change)="setFilter(filter.key, $any($event.target).value)"
            >
              <option value="">All</option>
              @for (option of filter.options; track option.code) {
                <option [value]="option.code">{{ option.label }}</option>
              }
            </select>
          </label>
        }
        @if (canExport()) {
          <div class="ml-auto flex gap-2">
            <button type="button" class="min-h-10 px-3 text-primary" (click)="export('csv')">
              Export CSV
            </button>
            <button type="button" class="min-h-10 px-3 text-primary" (click)="export('xlsx')">
              Export XLSX
            </button>
          </div>
        }
      </div>
      <p class="text-caption text-text-muted" aria-live="polite">{{ summary() }}</p>
      <div class="overflow-x-auto rounded-card border border-border">
        <table
          class="w-full border-collapse text-dense tabular-nums"
          [attr.aria-label]="label()"
          [attr.aria-busy]="loading()"
        >
          <thead class="bg-surface-muted text-left text-caption text-text-muted">
            <tr>
              <th class="w-10 p-2">
                <input
                  type="checkbox"
                  aria-label="Select all loaded rows"
                  [checked]="allSelected()"
                  (change)="selectAll($any($event.target).checked)"
                />
              </th>
              @for (column of columns(); track column.key) {
                <th class="p-2 font-medium" [class.text-right]="column.numeric">
                  {{ column.header }}
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (view of rowViews(); track view.key; let i = $index) {
              @let row = view.row;
              <tr
                class="border-t border-border hover:bg-row-hover focus:bg-row-hover focus:outline-2"
                [attr.tabindex]="i === active() ? 0 : -1"
                [attr.aria-selected]="view.selected"
                (keydown)="onRowKey($event, i, row)"
                (focus)="active.set(i)"
                (dblclick)="open.emit(row)"
              >
                <td class="p-2">
                  <input
                    type="checkbox"
                    tabindex="-1"
                    [attr.aria-label]="'Select ' + view.label"
                    [checked]="view.selected"
                    (change)="toggle(row)"
                  />
                </td>
                @for (column of columns(); track column.key) {
                  <td
                    class="p-2"
                    [class.text-right]="column.numeric"
                    [class.tabular-nums]="column.numeric"
                  >
                    {{ row[column.key] }}
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td class="p-4 text-center text-text-muted" [attr.colspan]="columns().length + 1">
                  {{ loading() ? 'Loading…' : 'No matching records' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (nextCursor()) {
        <button
          type="button"
          class="min-h-10 justify-self-center px-3 text-primary"
          [disabled]="loading()"
          (click)="loadMore()"
        >
          Load more
        </button>
      }
    </div>
  `,
})
export class DataTable<T extends object> {
  readonly label = input.required<string>();
  readonly columns = input.required<Column<T>[]>();
  readonly source = input.required<TableSource<T>>();
  readonly rowKey = input.required<(row: T) => string>();
  readonly rowLabel = input<(row: T) => string>((row) => String(Object.values(row)[0]));
  readonly searchTypes = input<Option[]>([{ code: 'ALL', label: 'All' }]);
  readonly filters = input<TableFilter[]>([]);
  readonly canExport = input(false);
  readonly exportName = input('export');
  readonly debounceMs = input(300);
  readonly open = output<T>();
  readonly selectionChange = output<T[]>();

  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');
  protected readonly searchType = signal('');
  protected readonly text = signal('');
  protected readonly filterValues = signal<Record<string, string>>({});
  protected readonly rows = signal<T[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly selected = signal(new Set<string>());
  /** Rows with key, label and selection derived once (no template method calls, §3.2). */
  protected readonly rowViews = computed(() => {
    const key = this.rowKey();
    const label = this.rowLabel();
    const selected = this.selected();
    return this.rows().map((row) => ({
      row,
      key: key(row),
      label: label(row),
      selected: selected.has(key(row)),
    }));
  });
  protected readonly active = signal(0);
  protected readonly allSelected = computed(
    () =>
      this.rows().length > 0 && this.rows().every((row) => this.selected().has(this.rowKey()(row))),
  );
  protected readonly summary = computed(() => {
    const count = this.selected().size;
    return `${this.rows().length} loaded${this.nextCursor() ? ', more available' : ''}${count ? ` · ${count} selected` : ''}`;
  });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private request = 0;

  constructor() {
    effect(() => {
      const query = {
        searchType: this.searchType() || (this.searchTypes()[0]?.code ?? ''),
        text: this.text(),
        filters: this.filterValues(),
        cursor: null,
      };
      untracked(() => void this.fetch(query, true));
    });
  }

  protected typed(value: string) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.text.set(value.trim()), this.debounceMs());
  }

  protected setFilter(key: string, value: string) {
    this.filterValues.update((filters) => ({ ...filters, [key]: value }));
  }

  protected loadMore() {
    void this.fetch(
      {
        searchType: this.searchType() || (this.searchTypes()[0]?.code ?? ''),
        text: this.text(),
        filters: this.filterValues(),
        cursor: this.nextCursor(),
      },
      false,
    );
  }

  private async fetch(query: TableQuery, reset: boolean) {
    const request = ++this.request;
    this.loading.set(true);
    try {
      const page = await this.source()(query);
      if (request !== this.request) return; // a newer query won
      this.rows.update((rows) => (reset ? page.rows : [...rows, ...page.rows]));
      this.nextCursor.set(page.nextCursor);
      if (reset) {
        // The roving tab stop must point at a row that exists, or Tab skips the table.
        this.active.set(0);
        this.setSelection(new Set());
      }
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  protected toggle(row: T) {
    const next = new Set(this.selected());
    const key = this.rowKey()(row);
    if (!next.delete(key)) next.add(key);
    this.setSelection(next);
  }

  protected selectAll(checked: boolean) {
    this.setSelection(new Set(checked ? this.rows().map(this.rowKey()) : []));
  }

  private setSelection(keys: Set<string>) {
    this.selected.set(keys);
    this.selectionChange.emit(this.rows().filter((row) => keys.has(this.rowKey()(row))));
  }

  protected onRowKey(event: KeyboardEvent, index: number, row: T) {
    const move = (to: number) => {
      event.preventDefault();
      const target = Math.max(0, Math.min(this.rows().length - 1, to));
      this.active.set(target);
      (
        (event.currentTarget as HTMLElement).parentElement?.children[target] as HTMLElement
      )?.focus();
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === ' ') {
      event.preventDefault();
      this.toggle(row);
    } else if (event.key === 'Enter') this.open.emit(row);
  }

  protected shortcut(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    const typing =
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable;
    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      this.searchBox()?.nativeElement.focus();
    }
  }

  protected export(format: 'csv' | 'xlsx') {
    const chosen = this.rows().filter((row) => this.selected().has(this.rowKey()(row)));
    const rows = chosen.length ? chosen : this.rows();
    if (format === 'csv') {
      download(
        `${this.exportName()}.csv`,
        '\uFEFF' + toCsv(this.columns(), rows),
        'text/csv;charset=utf-8',
      );
    } else {
      download(
        `${this.exportName()}.xlsx`,
        toXlsx(this.columns(), rows),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
    }
  }
}
