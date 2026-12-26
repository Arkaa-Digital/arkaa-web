import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualForOf,
  CdkVirtualScrollViewport,
} from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Button } from '../primitives/button';
import { Icon } from '../primitives/icon';
import { Menu, type MenuItem } from '../primitives/menu';
import { StatusChip } from '../primitives/status-chip';
import { Switch } from '../primitives/switch';
import { type Column, download, toCsv, toXlsx } from './export';
import {
  columnMenu,
  pinnedLeft,
  rowSpan,
  splitRowActions,
  toggleColumn,
  visibleColumns,
} from './table-columns';
import { buildQuery, type TableQuery, viewOrder } from './table-query';
import { ariaSort, nextSort, type TableSort } from './table-sort';
import { bulkLabel, rangeLabel } from './grid-footer';
import { flipSwitch } from './table-switch';
import { gridSelectionKey } from './grid-keys';
import { GRID_SKELETON_ROWS, gridEmptyState } from './grid-states';
import { type GridAnchor, gridAnchor, rendersVirtually } from './grid-virtual';
import { opensOnRowClick } from './grid-rows';
import {
  DEFAULT_GRID_PREFERENCES,
  GRID_MAX_WIDTH,
  GRID_MIN_WIDTH,
  GRID_PREFERENCE_SCOPE,
  GRID_WIDTH_STEP,
  GridPreferenceSync,
  type GridTextStep,
  gridTextMetrics,
  stepGridText,
  withWidth,
} from './grid-preferences';

export type TableDensity = 'comfortable' | 'compact';

export interface Option {
  code: string;
  label: string;
}

export interface TableFilter {
  key: string;
  label: string;
  options: Option[];
}

export type { TableQuery } from './table-query';

export interface TablePage<T> {
  rows: T[];
  nextCursor: string | null;
  /** All rows matching the query, when the source counts them (WEB-035 footer). */
  total?: number | null;
}

let nextTableId = 0;

/** Frames a grid waits for the virtual viewport to size its rows before giving up the scroll. */
const GRID_RESTORE_FRAMES = 10;

/**
 * Tables on the page, for the `/` shortcut. With more than one grid, `/` goes to the grid that
 * holds focus, else the one used last, else the first on the page; exactly one search is focused.
 */
const shortcutTables = new Set<DataTable<never>>();
let lastUsedTable: DataTable<never> | null = null;

export type TableSource<T> = (query: TableQuery) => Promise<TablePage<T>>;

/**
 * Server-driven list: search type + debounced search, filters, multi-select, cursor "load more",
 * CSV/XLSX export of selected (or all loaded) rows, and keyboard use:
 * "/" focuses search, arrow keys move between rows, Space selects, Enter opens.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-data-table',
  imports: [
    Button,
    Icon,
    Menu,
    StatusChip,
    Switch,
    NgTemplateOutlet,
    CdkVirtualScrollViewport,
    CdkFixedSizeVirtualScroll,
    CdkVirtualForOf,
  ],
  host: {
    '(document:keydown)': 'shortcut($event)',
    '(focusin)': 'markUsed()',
    '(pointerdown)': 'markUsed()',
  },
  // Grid rows draw the selected accent and the focus ring on their cells: the pinned cells sit
  // above the row and would hide an outline or shadow drawn on the row itself.
  styles: `
    tr[data-grid-row]:focus-visible {
      outline: none;
    }
    tr[data-grid-row][aria-selected='true'] > td:first-child {
      box-shadow: inset 2px 0 0 var(--color-primary);
    }
    tr[data-grid-row]:focus-visible > td {
      box-shadow:
        inset 0 2px 0 var(--color-primary),
        inset 0 -2px 0 var(--color-primary);
    }
    tr[data-grid-row]:focus-visible > td:first-child {
      box-shadow:
        inset 2px 0 0 var(--color-primary),
        inset 0 2px 0 var(--color-primary),
        inset 0 -2px 0 var(--color-primary);
    }
    tr[data-grid-row]:focus-visible > td:last-child {
      box-shadow:
        inset -2px 0 0 var(--color-primary),
        inset 0 2px 0 var(--color-primary),
        inset 0 -2px 0 var(--color-primary);
    }
  `,
  template: `
    <div class="grid gap-3">
      @if (!plain()) {
        @if (bulk()) {
          <div
            class="flex min-h-10 flex-wrap items-center gap-2 rounded-card bg-surface-muted px-3"
            role="toolbar"
            aria-label="Bulk actions"
            data-testid="grid-bulk-bar"
          >
            <span class="text-dense font-medium" aria-live="polite">{{ bulkText() }}</span>
            <ng-content select="[table-bulk]" />
            <button
              arkaaButton
              variant="ghost"
              type="button"
              class="ml-auto"
              (click)="clearSelection()"
            >
              Clear
            </button>
          </div>
        }
        <div
          class="flex flex-wrap items-end gap-2"
          role="search"
          [style.display]="bulk() ? 'none' : null"
        >
          @if (inlineSearch()) {
            <select
              class="min-h-10 rounded border border-border bg-surface px-2"
              aria-label="Search by"
              (change)="searchType.set($any($event.target).value)"
            >
              @for (type of searchTypes(); track type.code) {
                <option [value]="type.code">{{ type.label }}</option>
              }
            </select>
            <span class="relative inline-flex min-w-64 items-center">
              <arkaa-icon
                name="search"
                [size]="16"
                class="pointer-events-none absolute left-2 text-text-muted"
              />
              <input
                #search
                type="search"
                class="min-h-10 w-full rounded border border-border bg-surface pr-2 pl-8"
                [attr.aria-label]="'Search ' + label()"
                [placeholder]="searchPlaceholder()"
                (input)="typed($any($event.target).value)"
              />
            </span>
            <ng-content select="[table-toolbar]" />
          } @else {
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
          }
          @for (filter of filters(); track filter.key) {
            <label class="grid gap-1 text-caption font-medium">
              {{ filter.label }}
              <select
                #gridFilter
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
              <button arkaaButton variant="secondary" type="button" (click)="export('csv')">
                <arkaa-icon name="download" [size]="16" /> Export CSV
              </button>
              <button arkaaButton variant="secondary" type="button" (click)="export('xlsx')">
                <arkaa-icon name="download" [size]="16" /> Export XLSX
              </button>
            </div>
          }
          <arkaa-menu
            label="Columns"
            variant="ghost"
            align="end"
            [class.ml-auto]="!canExport()"
            [items]="columnItems()"
            (selected)="toggleColumn($event)"
          />
          <button
            arkaaButton
            variant="ghost"
            type="button"
            [attr.aria-pressed]="compact()"
            (click)="toggleDensity()"
          >
            {{ compact() ? 'Comfortable rows' : 'Compact rows' }}
          </button>
          @if (gridId()) {
            <span class="inline-flex" role="group" aria-label="Text size">
              <button
                arkaaButton
                variant="ghost"
                type="button"
                data-testid="grid-text-smaller"
                [disabled]="textStep() === -1"
                (click)="stepText(-1)"
              >
                <span aria-hidden="true">A-</span><span class="sr-only">Smaller text</span>
              </button>
              <button
                arkaaButton
                variant="ghost"
                type="button"
                data-testid="grid-text-larger"
                [disabled]="textStep() === 1"
                (click)="stepText(1)"
              >
                <span aria-hidden="true">A+</span><span class="sr-only">Larger text</span>
              </button>
            </span>
          }
        </div>
        <p class="text-caption text-text-muted" aria-live="polite">{{ summary() }}</p>
      }
      <ng-template #headRow>
        <tr>
          @if (selectable() && single()) {
            <th
              class="w-10 p-2"
              [class]="gridId() ? 'sticky left-0 z-[1] min-w-10 bg-surface-muted' : ''"
            >
              <span class="sr-only">Choose</span>
            </th>
          } @else if (!plain() && selectable()) {
            <th
              class="w-10 p-2"
              [class]="gridId() ? 'sticky left-0 z-[1] min-w-10 bg-surface-muted' : ''"
            >
              <input
                type="checkbox"
                aria-label="Select all loaded rows"
                [checked]="allSelected()"
                (change)="selectAll($any($event.target).checked)"
              />
            </th>
          }
          @for (column of headers(); track column.key; let c = $index) {
            <th
              #head
              class="font-medium"
              [class]="c === 0 && identityLeft() !== null ? 'sticky z-[1] bg-surface-muted' : ''"
              [style.left.px]="c === 0 ? identityLeft() : null"
              [class.p-2]="!compact() && !flush()"
              [class.px-4]="flush()"
              [class.py-3]="flush()"
              [class.px-2]="compact()"
              [class.py-1]="compact()"
              [class.text-right]="column.numeric"
              [class.relative]="gridId()"
              [style.width.px]="column.width"
              [attr.aria-sort]="column.ariaSort"
            >
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded hover:text-text focus-visible:outline-2"
                [class.font-medium]="!sortIcons()"
                [class.font-semibold]="sortIcons()"
                [class.text-dense]="sortIcons()"
                (click)="sortBy(column.key)"
              >
                {{ column.header }}
                @if (sortIcons() && column.ariaSort !== 'none') {
                  <arkaa-icon
                    name="arrow-down"
                    [size]="14"
                    class="text-primary"
                    [class.rotate-180]="column.ariaSort === 'ascending'"
                  />
                } @else if (sortIcons()) {
                  <arkaa-icon name="arrows-up-down" [size]="14" class="text-text-muted" />
                } @else if (column.ariaSort !== 'none') {
                  <arkaa-icon
                    name="chevron-down"
                    [size]="14"
                    [class.rotate-180]="column.ariaSort === 'ascending'"
                  />
                } @else if (inlineSearch()) {
                  <arkaa-icon name="sort" [size]="14" class="text-text-muted" />
                }
              </button>
              @if (gridId()) {
                <span
                  role="separator"
                  tabindex="0"
                  aria-orientation="vertical"
                  class="absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none hover:bg-border focus-visible:bg-primary focus-visible:outline-none"
                  [attr.aria-label]="'Resize ' + column.header"
                  [attr.aria-valuenow]="column.width ?? head.offsetWidth"
                  [attr.aria-valuemin]="minWidth"
                  [attr.aria-valuemax]="maxWidth"
                  [attr.data-testid]="'resize-' + column.key"
                  (pointerdown)="startResize($event, column.key)"
                  (dblclick)="setWidth(column.key, null)"
                  (keydown)="resizeKey($event, column.key)"
                ></span>
              }
            </th>
          }
          @if (rowActions().length) {
            <th class="w-12 p-2" [class]="gridId() ? 'sticky right-0 z-[1] bg-surface-muted' : ''">
              <span class="sr-only">Actions</span>
            </th>
          }
        </tr>
      </ng-template>
      <ng-template #rowTemplate let-view let-i="index">
        @let row = view.row;
        <tr
          class="group border-t border-border hover:bg-row-hover focus:bg-row-hover focus:outline-2"
          [class.bg-surface]="gridId()"
          [attr.tabindex]="i === active() ? 0 : -1"
          [attr.aria-selected]="view.selected"
          [style.background-color]="gridId() && view.selected ? 'var(--color-row-selected)' : null"
          [attr.data-grid-row]="gridId() ? '' : null"
          [attr.data-row]="i"
          [style.height.px]="virtualRows() || textStep() !== 0 ? rowHeight() : null"
          (keydown)="onRowKey($event, i, row)"
          (focus)="active.set(i)"
          (dblclick)="!gridId() && open.emit(row)"
          (click)="rowClick($event, row)"
        >
          @if (selectable() && single()) {
            <td
              [class]="gridId() ? 'sticky left-0 z-[1] min-w-10 bg-inherit' : ''"
              [class.p-2]="!compact()"
              [class.px-2]="compact()"
              [class.py-1]="compact()"
            >
              <input
                type="radio"
                class="size-4 accent-primary"
                tabindex="-1"
                [name]="radioName"
                [attr.aria-label]="'Select ' + view.label"
                [checked]="view.selected"
                (change)="choose(row)"
              />
            </td>
          } @else if (!plain() && selectable()) {
            <td
              [class]="gridId() ? 'sticky left-0 z-[1] min-w-10 bg-inherit' : ''"
              [class.p-2]="!compact()"
              [class.px-2]="compact()"
              [class.py-1]="compact()"
            >
              <input
                type="checkbox"
                tabindex="-1"
                [attr.aria-label]="'Select ' + view.label"
                [checked]="view.selected"
                (change)="toggle(row)"
              />
            </td>
          }
          @for (cell of view.cells; track cell.key; let c = $index) {
            <td
              [class]="c === 0 && identityLeft() !== null ? 'sticky z-[1] bg-inherit' : ''"
              [style.left.px]="c === 0 ? identityLeft() : null"
              [class.p-2]="!compact() && !flush()"
              [class.px-4]="flush()"
              [class.py-3]="flush()"
              [class.text-body]="flush()"
              [class.px-2]="compact()"
              [class.py-1]="compact()"
              [class.text-right]="cell.numeric"
              [class.tabular-nums]="cell.numeric"
              [class.whitespace-nowrap]="gridId()"
              (mouseenter)="gridId() && hint($event)"
              (focusin)="gridId() && hint($event)"
            >
              @if (cell.toggle) {
                <arkaa-switch
                  #toggleSwitch
                  [label]="cell.toggle.label"
                  [checked]="cell.value === true"
                  [disabled]="cell.toggle.disabled"
                  (checkedChange)="flip(toggleSwitch, cell.key, row, cell.value === true, $event)"
                />
              } @else if (cell.tone && cell.value !== '') {
                <arkaa-status-chip [tone]="cell.tone">{{ cell.value }}</arkaa-status-chip>
                @if (cell.sub) {
                  <span class="block text-caption text-text-muted">{{ cell.sub }}</span>
                }
              } @else if (gridId()) {
                <span
                  class="block truncate"
                  data-cell-text
                  [style.max-width.px]="widths()[cell.key] ?? null"
                  >{{ cell.value }}</span
                >
                @if (cell.sub) {
                  <span class="block truncate text-caption text-text-muted">{{ cell.sub }}</span>
                }
              } @else {
                {{ cell.value }}
                @if (cell.sub) {
                  <span class="block text-caption text-text-muted">{{ cell.sub }}</span>
                }
              }
            </td>
          }
          @if (rowActions().length) {
            <td
              class="px-2 text-right"
              [class]="gridId() ? 'sticky right-0 z-[1] bg-inherit' : ''"
              data-testid="row-actions"
            >
              <span
                class="inline-flex items-center gap-1"
                [class]="
                  gridId()
                    ? 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100 [@media(hover:none)]:opacity-100'
                    : ''
                "
              >
                @if (actionSplit().primary; as primary) {
                  <button
                    arkaaButton
                    variant="ghost"
                    size="compact"
                    type="button"
                    [iconOnly]="true"
                    [label]="primary.label + ' for ' + view.label"
                    [attr.data-testid]="'row-primary-' + primary.id"
                    (click)="rowAction.emit({ action: primary.id, row })"
                  >
                    <arkaa-icon [name]="primary.icon!" [size]="16" />
                  </button>
                }
                @if (actionSplit().menu.length) {
                  <arkaa-menu
                    variant="ghost"
                    size="compact"
                    align="end"
                    [iconOnly]="true"
                    [items]="actionSplit().menu"
                    [label]="'Actions for ' + view.label"
                    (selected)="rowAction.emit({ action: $event, row })"
                  >
                    <arkaa-icon arkaaMenuTrigger name="more" [size]="16" />
                  </arkaa-menu>
                }
              </span>
            </td>
          }
        </tr>
      </ng-template>
      <ng-template #emptyRows>
        @switch (emptyState()) {
          @case ('error') {
            <tr>
              <td class="p-4 text-center" [attr.colspan]="span()" role="alert">
                <p class="mb-2 text-error">{{ error() }}</p>
                <button arkaaButton variant="secondary" type="button" (click)="retry()">
                  <arkaa-icon name="refresh" [size]="16" /> Try again
                </button>
              </td>
            </tr>
          }
          @case ('loading') {
            @for (line of skeleton; track line) {
              <tr
                class="border-t border-border"
                aria-hidden="true"
                data-testid="grid-skeleton-row"
                [style.height.px]="rowHeight()"
              >
                <td [attr.colspan]="span()" class="px-2">
                  <span class="block h-4 animate-pulse rounded bg-surface-muted"></span>
                </td>
              </tr>
            }
          }
          @case ('filtered') {
            <tr>
              <td class="p-4 text-center" [attr.colspan]="span()" data-testid="grid-filtered-empty">
                <p class="mb-2 text-text-muted">No matching rows</p>
                <button arkaaButton variant="secondary" type="button" (click)="clearFilters()">
                  Clear filters
                </button>
              </td>
            </tr>
          }
          @default {
            <tr>
              <td class="p-4 text-center text-text-muted" [attr.colspan]="span()">
                {{ emptyText() }}
              </td>
            </tr>
          }
        }
      </ng-template>
      @if (virtualRows()) {
        <cdk-virtual-scroll-viewport
          class="rounded-card border border-border bg-surface shadow-sm"
          [itemSize]="rowHeight()"
          [style.height]="maxHeight()"
          (scroll)="syncHeader()"
          (scrolledIndexChange)="syncHeader()"
        >
          <table
            class="w-full border-collapse tabular-nums"
            [class]="textClass()"
            [attr.aria-label]="label()"
            [attr.aria-busy]="loading()"
          >
            <thead
              class="sticky top-0 z-10 bg-surface-muted text-left text-caption text-text-muted shadow-[inset_0_-1px_0_var(--color-border)]"
              [style.top.px]="headerOffset()"
            >
              <ng-container [ngTemplateOutlet]="headRow" />
            </thead>
            <tbody>
              <ng-container
                *cdkVirtualFor="let view of rowViews(); let i = index; trackBy: trackView"
              >
                <ng-container
                  [ngTemplateOutlet]="rowTemplate"
                  [ngTemplateOutletContext]="{ $implicit: view, index: i }"
                />
              </ng-container>
              @if (!rowViews().length) {
                <ng-container [ngTemplateOutlet]="emptyRows" />
              }
            </tbody>
          </table>
        </cdk-virtual-scroll-viewport>
      } @else {
        <div
          #plainScroll
          data-testid="grid-scroll"
          class="overflow-auto bg-surface"
          [class.rounded-card]="!flush()"
          [class.border]="!flush()"
          [class.border-border]="!flush()"
          [class.shadow-sm]="!flush()"
          [style.max-height]="maxHeight()"
        >
          <table
            class="w-full border-collapse tabular-nums"
            [class]="textClass()"
            [attr.aria-label]="label()"
            [attr.aria-busy]="loading()"
          >
            <thead
              class="sticky top-0 z-10 bg-surface-muted text-left text-caption text-text-muted shadow-[inset_0_-1px_0_var(--color-border)]"
            >
              <ng-container [ngTemplateOutlet]="headRow" />
            </thead>
            <tbody>
              @for (view of rowViews(); track view.key; let i = $index) {
                <ng-container
                  [ngTemplateOutlet]="rowTemplate"
                  [ngTemplateOutletContext]="{ $implicit: view, index: i }"
                />
              } @empty {
                <ng-container [ngTemplateOutlet]="emptyRows" />
              }
            </tbody>
          </table>
        </div>
      }
      @if (gridId() && !plain()) {
        <p class="text-caption text-text-muted tabular-nums" data-testid="grid-range">
          {{ range() }}
        </p>
      }
      @if (error() && rowViews().length) {
        <div
          class="flex flex-wrap items-center justify-center gap-2 text-error"
          role="alert"
          data-testid="table-load-error"
        >
          <span>{{ error() }}</span>
          <button arkaaButton variant="secondary" type="button" (click)="retry()">
            <arkaa-icon name="refresh" [size]="16" /> Try again
          </button>
        </div>
      } @else if (nextCursor()) {
        <button
          arkaaButton
          variant="secondary"
          type="button"
          class="justify-self-center"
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
  /** Shown when the list has no rows and nothing narrows it: name what is missing. */
  readonly emptyText = input('No records yet');
  readonly density = input<TableDensity>('comfortable');
  /** Height of the scroll area; the header stays visible while rows scroll. */
  readonly maxHeight = input('70vh');
  /** The source sorts: a header click asks the server for the first page in the new order. */
  readonly serverSort = input(false);
  /** Render only the visible rows from the first page; grids switch on their own above 100 rows. */
  readonly virtual = input(false);
  /** "/" focuses this table's search; set false on all but one table of a page. */
  readonly searchShortcut = input(true);
  /** A short read-only list (DOC-007 08e step history): no search bar, count or row selection. */
  readonly plain = input(false);
  /** Actions offered per row in a menu at the end of the row. */
  readonly rowActions = input<MenuItem[]>([]);
  /**
   * Id of the most common row action, shown as an icon button before the `...` menu (standard 04
   * §5). It needs an icon and cannot be a danger action; otherwise it stays in the menu.
   */
  readonly primaryAction = input<string | null>(null);
  /** Rows can be selected (checkbox column); off for lists with no bulk action (DOC-007 12). */
  readonly selectable = input(true);
  /** One row at a time, chosen with a radio button or by clicking the row (DOC-007 12e). */
  readonly single = input(false);
  protected readonly radioName = `arkaa-table-choice-${nextTableId++}`;
  /** One-row toolbar (DOC-007 12): field selector, search box, then the projected [table-toolbar] content. */
  readonly inlineSearch = input(false);
  /** Shows the sort icon on every sortable header, as in DOC-007 12d. */
  readonly sortIcons = input(false);
  /** No frame and roomier rows, for a table inside a drawer or dialog (DOC-007 12d, 12e). */
  readonly flush = input(false);
  /** Sort shown on first load, such as rows by number ascending. */
  readonly initialSort = input<TableSort | null>(null);
  readonly searchPlaceholder = input('Search');
  /**
   * Screen id of this grid (WEB-035). When set, A- / A+ is offered and the hidden columns, sort
   * and text step are kept per user on this device as `grid:<id>:<user>`.
   */
  readonly gridId = input<string | null>(null);
  readonly rowAction = output<{ action: string; row: T }>();
  /** A switch column was flipped; the row keeps its value until the rows are reloaded. */
  readonly toggled = output<{ key: string; row: T; checked: boolean }>();
  readonly open = output<T>();
  readonly selectionChange = output<T[]>();

  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');
  /** The grid's own filter selects; projected toolbar content is never touched. */
  private readonly filterFields = viewChildren<ElementRef<HTMLSelectElement>>('gridFilter');
  private readonly element: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly searchType = signal('');
  protected readonly text = signal('');
  protected readonly filterValues = signal<Record<string, string>>({});
  protected readonly rows = signal<T[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly total = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly selected = signal(new Set<string>());
  protected readonly error = signal('');
  protected readonly sort = linkedSignal<TableSort | null>(() => this.initialSort());
  private readonly densityChoice = signal<TableDensity | null>(null);
  protected readonly actionSplit = computed(() =>
    splitRowActions(this.rowActions(), this.primaryAction()),
  );

  /** Left offset of the pinned identity column (first shown) in grid mode; null when unpinned. */
  protected readonly identityLeft = computed(() =>
    this.gridId() ? pinnedLeft(0, this.selectable() && (this.single() || !this.plain())) : null,
  );

  protected readonly compact = computed(
    () => (this.densityChoice() ?? this.density()) === 'compact',
  );
  protected readonly skeleton = Array.from({ length: GRID_SKELETON_ROWS }, (_, i) => i);
  protected readonly emptyState = computed(() =>
    gridEmptyState({
      error: this.error(),
      loading: this.loading(),
      text: this.text(),
      filters: this.filterValues(),
    }),
  );
  protected readonly span = computed(() =>
    rowSpan(this.shown().length, {
      selection: this.selectable() && (this.single() || !this.plain()),
      actions: this.rowActions().length > 0,
    }),
  );
  /** A- / A+ step of this grid (WEB-035); 0 keeps the shared dense text. */
  protected readonly minWidth = GRID_MIN_WIDTH;
  protected readonly maxWidth = GRID_MAX_WIDTH;
  protected readonly textStep = signal<GridTextStep>(0);
  protected readonly textClass = computed(() =>
    this.textStep() === 0 ? 'text-dense' : gridTextMetrics(this.textStep()).textClass,
  );
  protected readonly rowHeight = computed(
    () => gridTextMetrics(this.textStep()).rowPx + (this.compact() ? 0 : 8),
  );
  protected readonly headerOffset = signal(0);
  private readonly viewport = viewChild(CdkVirtualScrollViewport);
  private readonly plainScroll = viewChild<ElementRef<HTMLElement>>('plainScroll');
  private readonly injector = inject(Injector);
  protected readonly trackView = (_: number, view: { key: string }) => view.key;
  /** Keys of columns the user hid with the column chooser. */
  protected readonly hidden = signal<ReadonlySet<string>>(new Set());
  /** Widths the user dragged to; a column without one sizes to its content. */
  protected readonly widths = signal<Readonly<Record<string, number>>>({});
  protected readonly shown = computed(() => visibleColumns(this.columns(), this.hidden()));
  protected readonly columnItems = computed(() => columnMenu(this.columns(), this.hidden()));
  protected readonly headers = computed(() =>
    this.shown().map((column) => ({
      ...column,
      key: String(column.key),
      ariaSort: ariaSort(this.sort(), String(column.key)),
      width: this.widths()[String(column.key)] ?? null,
    })),
  );
  /** Virtual viewport when the screen asks for it or above 100 loaded rows (AC 1). */
  protected readonly virtualRows = computed(() =>
    rendersVirtually(this.virtual(), this.rows().length),
  );
  /** Rows with key, label and selection derived once (no template method calls, §3.2). */
  protected readonly rowViews = computed(() => {
    const key = this.rowKey();
    const label = this.rowLabel();
    const selected = this.selected();
    const columns = this.shown();
    const sort = this.sort();
    const by = sort && this.columns().find((c) => c.key === sort.key)?.sortKey;
    const order = by && sort ? { ...sort, key: String(by) } : sort;
    return viewOrder(this.rows(), order, this.serverSort()).map((row) => ({
      row,
      cells: columns.map((column) => ({
        key: column.key,
        value: column.display ? column.display(row[column.key]) : row[column.key],
        numeric: !!column.numeric,
        tone: column.tone?.(row[column.key]) ?? null,
        sub: column.sub ? row[column.sub] : null,
        toggle: column.toggle
          ? {
              label: column.toggle.label(row),
              disabled: column.toggle.disabled?.(row) ?? false,
            }
          : null,
      })),
      key: key(row),
      label: label(row),
      selected: selected.has(key(row)),
    }));
  });
  protected readonly active = signal(0);
  /** WEB-035: with a gridId, a multi-row selection replaces the toolbar with the bulk bar. */
  protected readonly bulk = computed(
    () => !!this.gridId() && this.selectable() && !this.single() && this.selected().size > 0,
  );
  protected readonly bulkText = computed(() => bulkLabel(this.selected().size));
  protected readonly range = computed(() => rangeLabel(this.rows().length, this.total()));
  protected readonly allSelected = computed(
    () =>
      this.rows().length > 0 && this.rows().every((row) => this.selected().has(this.rowKey()(row))),
  );
  protected readonly summary = computed(() => {
    const count = this.selected().size;
    return `${this.rows().length} loaded${this.nextCursor() ? ', more available' : ''}${count ? ` · ${count} selected` : ''}`;
  });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastQuery: { query: TableQuery; reset: boolean } | null = null;
  private request = 0;

  private readonly prefs = new GridPreferenceSync(
    inject(GRID_PREFERENCE_SCOPE, { optional: true }),
  );

  constructor() {
    effect(() => {
      const gridId = this.gridId();
      const columns = this.columns().map((column) => ({ key: String(column.key) }));
      untracked(() => void this.restore(gridId, columns));
    });
    effect(() => {
      const prefs = {
        ...DEFAULT_GRID_PREFERENCES,
        hidden: [...this.hidden()],
        widths: { ...this.widths() },
        sort: this.sort(),
        textStep: this.textStep(),
      };
      const gridId = this.gridId();
      untracked(() => this.prefs.changed(gridId, prefs));
    });
    inject(DestroyRef).onDestroy(() => void this.prefs.flush());
    const self = this as unknown as DataTable<never>;
    shortcutTables.add(self);
    inject(DestroyRef).onDestroy(() => {
      shortcutTables.delete(self);
      if (lastUsedTable === self) lastUsedTable = null;
    });
    effect(() => {
      // Sort is read (and so refetches) only when the server sorts.
      const serverSort = this.serverSort();
      const query = this.query(null, serverSort ? this.sort() : null);
      untracked(() => void this.fetch(query, true));
    });
  }

  private async restore(gridId: string | null, columns: { key: string }[]) {
    const prefs = await this.prefs.restore(gridId, columns);
    if (!prefs) return;
    this.hidden.set(new Set(prefs.hidden));
    this.widths.set(prefs.widths);
    if (prefs.sort) this.sort.set(prefs.sort);
    this.textStep.set(prefs.textStep);
  }

  /**
   * Standard 04 §5: grid cells stay on one line; a cell cut short by its column width shows its
   * full text as a tooltip, and a cell that fits has none.
   */
  protected hint(event: Event) {
    const cell = event.currentTarget as HTMLElement;
    const text = cell.querySelector<HTMLElement>('[data-cell-text]');
    if (text && text.scrollWidth > text.clientWidth) cell.title = text.textContent?.trim() ?? '';
    else cell.removeAttribute('title');
  }

  protected setWidth(key: string, width: number | null) {
    this.widths.update((widths) => withWidth(widths, key, width));
  }

  /** Drag the header edge; the pointer is captured so the drag continues outside the header. */
  protected startResize(event: PointerEvent, key: string) {
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    const cell = handle.parentElement as HTMLElement;
    const startX = event.clientX;
    const startWidth = cell.getBoundingClientRect().width;
    handle.setPointerCapture?.(event.pointerId);
    const move = (next: PointerEvent) => this.setWidth(key, startWidth + next.clientX - startX);
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  protected resizeKey(event: KeyboardEvent, key: string) {
    const delta = { ArrowLeft: -GRID_WIDTH_STEP, ArrowRight: GRID_WIDTH_STEP }[event.key];
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.setWidth(key, null);
      return;
    }
    if (!delta) return;
    event.preventDefault();
    const cell = (event.currentTarget as HTMLElement).parentElement as HTMLElement;
    this.setWidth(key, (this.widths()[key] ?? cell.getBoundingClientRect().width) + delta);
  }

  protected stepText(delta: -1 | 1) {
    this.textStep.update((step) => stepGridText(step, delta));
  }

  protected typed(value: string) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.text.set(value.trim()), this.debounceMs());
  }

  protected setFilter(key: string, value: string) {
    this.filterValues.update((filters) => ({ ...filters, [key]: value }));
  }

  /** Filtered-to-nothing: clears the search text and every filter, and reloads. */
  protected clearFilters() {
    clearTimeout(this.timer);
    const search = this.searchBox()?.nativeElement;
    if (search) search.value = '';
    for (const select of this.filterFields()) select.nativeElement.value = '';
    this.text.set('');
    this.filterValues.set({});
  }

  protected loadMore() {
    void this.fetch(this.query(this.nextCursor(), this.sort()), false);
  }

  private query(cursor: string | null, sort: TableSort | null): TableQuery {
    return buildQuery({
      searchType: this.searchType(),
      searchTypes: this.searchTypes(),
      text: this.text(),
      filters: this.filterValues(),
      cursor,
      sort,
      serverSort: this.serverSort(),
    });
  }

  private async fetch(query: TableQuery, reset: boolean) {
    const request = ++this.request;
    this.lastQuery = { query, reset };
    this.loading.set(true);
    this.error.set('');
    try {
      const page = await this.source()(query);
      if (request !== this.request) return; // a newer query won
      const wasVirtual = this.virtualRows();
      const kept = reset ? null : this.plainView();
      this.rows.update((rows) => (reset ? page.rows : [...rows, ...page.rows]));
      if (kept && !wasVirtual && this.virtualRows()) this.keepView(kept);
      this.nextCursor.set(page.nextCursor);
      if (reset || page.total !== undefined) this.total.set(page.total ?? null);
      if (reset) {
        // The roving tab stop must point at a row that exists, or Tab skips the table.
        this.active.set(0);
        this.setSelection(new Set());
      }
    } catch {
      if (request === this.request) {
        if (reset) {
          // The old rows, cursor and selection belong to the previous query: drop them all so
          // "Load more" cannot mix that cursor with the new query and retry asks for page one.
          this.rows.set([]);
          this.nextCursor.set(null);
          this.total.set(null);
          this.active.set(0);
          this.setSelection(new Set());
        }
        this.error.set(reset ? 'The list could not be loaded.' : 'More rows could not be loaded.');
      }
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  /** The row the user is looking at (or has focused) in the plain list, before the switch. */
  private plainView(): GridAnchor | null {
    const box = this.plainScroll()?.nativeElement;
    if (!box) return null;
    const area = box.getBoundingClientRect();
    const header = box.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const rows = [...box.querySelectorAll<HTMLElement>('tr[data-row]')].map((row) => {
      const rect = row.getBoundingClientRect();
      return { index: Number(row.dataset['row']), top: rect.top, bottom: rect.bottom };
    });
    const active = this.element.ownerDocument.activeElement as HTMLElement | null;
    const focused =
      active?.matches('tr[data-row]') && box.contains(active)
        ? Number(active.dataset['row'])
        : null;
    return gridAnchor(rows, { top: area.top, header }, focused);
  }

  /**
   * Load more crossed 100 rows and the grid switched to the virtual viewport: keep the row the
   * user was looking at in the same place and, when a row had the focus, give it back.
   */
  private keepView(kept: GridAnchor) {
    afterNextRender(
      () => {
        const viewport = this.viewport();
        if (!viewport) return;
        const element = viewport.getElementRef().nativeElement;
        // The viewport sizes and renders its rows a frame or two after it appears.
        const restore = (frames: number) => {
          const row = element.querySelector<HTMLElement>(`tr[data-row="${kept.index}"]`);
          const shift = row
            ? row.getBoundingClientRect().top - element.getBoundingClientRect().top - kept.offset
            : null;
          if (shift === null) viewport.scrollToIndex(kept.index);
          else if (Math.abs(shift) > 1) element.scrollTop += shift;
          if ((shift === null || Math.abs(shift) > 1) && frames > 0) {
            requestAnimationFrame(() => restore(frames - 1));
          } else if (row && kept.focused) row.focus({ preventScroll: true });
        };
        requestAnimationFrame(() => restore(GRID_RESTORE_FRAMES));
      },
      { injector: this.injector },
    );
  }

  /** The virtual viewport moves the table; shift the sticky header back so it stays on top. */
  protected syncHeader() {
    const viewport = this.viewport();
    if (viewport) this.headerOffset.set(-viewport.getOffsetToRenderedContentStart()!);
  }

  /** Loads the first page again with the current search, e.g. after the screen saved a row. */
  protected flip(control: Switch, key: string, row: T, value: boolean, checked: boolean) {
    flipSwitch(control.checked, value, checked, (wanted) =>
      this.toggled.emit({ key, row, checked: wanted }),
    );
  }

  reload() {
    void this.fetch(this.query(null, this.sort()), true);
  }

  protected retry() {
    if (this.lastQuery) void this.fetch(this.lastQuery.query, this.lastQuery.reset);
  }

  protected sortBy(key: string) {
    this.sort.update((current) => nextSort(current, key));
    this.active.set(0);
  }

  protected toggleColumn(key: string) {
    this.hidden.update((hidden) => toggleColumn(hidden, key, this.columns()));
  }

  protected toggleDensity() {
    this.densityChoice.set(this.compact() ? 'comfortable' : 'compact');
  }

  protected clearSelection() {
    this.setSelection(new Set());
  }

  /**
   * A row click chooses in single-select lists; in a grid (`gridId`) it opens the record unless
   * the click was on a control in the row or ended a text selection (standard 04 §5). It returns nothing on purpose: a handler that
   * returns false cancels the click, which stopped row checkboxes toggling with the pointer.
   */
  protected rowClick(event: MouseEvent, row: T): void {
    if (this.single() && this.selectable()) this.choose(row);
    else if (this.gridId() && event.detail <= 1) {
      const selection = this.element.ownerDocument.getSelection()?.toString() ?? '';
      if (opensOnRowClick(event.target as Element | null, selection)) this.open.emit(row);
    }
  }

  protected choose(row: T) {
    this.setSelection(new Set([this.rowKey()(row)]));
  }

  protected toggle(row: T) {
    if (this.single()) return this.choose(row);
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
      const body = (event.currentTarget as HTMLElement).parentElement;
      const focus = () =>
        (body?.querySelector(`[data-row="${target}"]`) as HTMLElement | null)?.focus();
      const viewport = this.viewport();
      if (viewport) {
        viewport.scrollToIndex(target);
        requestAnimationFrame(() => requestAnimationFrame(focus));
      } else focus();
    };
    const selection = gridSelectionKey(event, {
      multi: this.selectable() && !this.single(),
      hasSelection: this.selected().size > 0,
    });
    if (selection) {
      event.preventDefault();
      event.stopPropagation();
      if (selection === 'select-page') this.selectAll(true);
      else this.clearSelection();
    } else if (event.key === 'ArrowDown') move(index + 1);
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
    if (event.key === '/' && this.searchShortcut() && !typing && !event.ctrlKey && !event.metaKey) {
      if (event.defaultPrevented || this.shortcutTarget() !== (this as unknown)) return;
      event.preventDefault();
      this.searchBox()?.nativeElement.focus();
    }
  }

  protected markUsed() {
    lastUsedTable = this as unknown as DataTable<never>;
  }

  /** The one table that takes `/`: the one holding focus, else the one used last, else the first. */
  private shortcutTarget(): DataTable<never> | undefined {
    const tables = [...shortcutTables]
      .filter((table) => table.searchShortcut() && table.searchBox() && table.element.isConnected)
      .sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
    const active = this.element.ownerDocument.activeElement;
    return (
      tables.find((table) => active && table.element.contains(active)) ??
      tables.find((table) => table === lastUsedTable) ??
      tables[0]
    );
  }

  protected export(format: 'csv' | 'xlsx') {
    const chosen = this.rows().filter((row) => this.selected().has(this.rowKey()(row)));
    const rows = chosen.length ? chosen : this.rows();
    if (format === 'csv') {
      download(
        `${this.exportName()}.csv`,
        '\uFEFF' + toCsv(this.shown(), rows),
        'text/csv;charset=utf-8',
      );
    } else {
      download(
        `${this.exportName()}.xlsx`,
        toXlsx(this.shown(), rows),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
    }
  }
}
