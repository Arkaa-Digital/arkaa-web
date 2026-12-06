import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  GlobalIndicatorApi,
  type IndicatorDetail,
  type IndicatorSummary,
  indicatorErrorText,
  moveCode,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

/** MDM-S01 Global Indicator list and MDM-S02 detail (BR-MDM-01). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-global-indicators',
  imports: [Drawer],
  template: `
    <section class="grid gap-6 p-6 lg:grid-cols-[18rem_1fr]">
      <h1 class="text-page font-semibold lg:col-span-2">Global Indicators</h1>
      <div>
        <label class="grid gap-1">
          Search indicators
          <input type="search" [class]="field" (input)="search($any($event.target).value)" />
        </label>
        @for (group of groups(); track group.module) {
          <h2 class="mt-4 font-semibold">{{ group.module }}</h2>
          <ul class="grid gap-1">
            @for (item of group.indicators; track item.code) {
              <li>
                <button
                  type="button"
                  class="min-h-10 w-full rounded px-2 text-left"
                  [attr.aria-current]="selected()?.code === item.code || null"
                  (click)="open(item.code)"
                >
                  {{ item.name }}
                  @if (item.locked) {
                    <span class="text-sm">(system)</span>
                  }
                  <span class="block text-sm opacity-70">{{ item.code }}</span>
                </button>
              </li>
            }
          </ul>
        } @empty {
          <p class="mt-4">No indicators match.</p>
        }
      </div>
      @if (selected(); as indicator) {
        <div class="grid content-start gap-4">
          <div class="flex items-center gap-4">
            <h2 class="text-section font-semibold">{{ indicator.name }}</h2>
            <button type="button" class="ml-auto min-h-10 px-3" (click)="adding.set(true)">
              Add value
            </button>
          </div>
          @if (message()) {
            <p role="status">{{ message() }}</p>
          }
          @if (error()) {
            <p role="alert">{{ error() }}</p>
          }
          <table class="text-left" aria-label="Values">
            <thead>
              <tr>
                <th class="pr-4">Order</th>
                <th class="pr-4">Code</th>
                <th class="pr-4">Display text</th>
                <th class="pr-4">Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (v of indicator.values; track v.code; let i = $index; let last = $last) {
                <tr>
                  <td>{{ v.sortOrder }}</td>
                  <td>{{ v.code }}</td>
                  <td>
                    <input
                      [class]="field"
                      [attr.aria-label]="'Display text for ' + v.code"
                      [value]="v.display"
                      (change)="relabel(v.code, $any($event.target).value)"
                    />
                  </td>
                  <td>{{ v.active ? 'Active' : 'Inactive' }}{{ v.locked ? ' (system)' : '' }}</td>
                  <td class="flex gap-2">
                    <button type="button" [disabled]="i === 0" (click)="move(v.code, -1)">
                      Up
                    </button>
                    <button type="button" [disabled]="last" (click)="move(v.code, 1)">Down</button>
                    @if (!v.locked && v.active) {
                      <button type="button" (click)="deactivate(v.code)">Deactivate</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <arkaa-drawer title="Add value" [(open)]="adding">
            <form id="add-value" class="grid gap-3" (submit)="$event.preventDefault(); add()">
              <label class="grid gap-1">
                Code
                <input [class]="field" required #code (input)="draft.code = code.value" />
              </label>
              <label class="grid gap-1">
                Display text
                <input [class]="field" required #display (input)="draft.display = display.value" />
              </label>
              <label class="grid gap-1">
                Active from
                <input type="date" [class]="field" #from (input)="draft.activeFrom = from.value" />
              </label>
              <label class="grid gap-1">
                Sort order (optional, 1 = first)
                <input
                  type="number"
                  min="1"
                  step="1"
                  [class]="field"
                  #order
                  (input)="draft.sortOrder = order.value"
                />
              </label>
              <label class="grid gap-1">
                Standard code (optional)
                <input [class]="field" #map (input)="draft.mapping = map.value" />
              </label>
              @if (drawerError()) {
                <p role="alert">{{ drawerError() }}</p>
              }
            </form>
            <button drawer-actions type="submit" form="add-value" class="min-h-10 px-3">
              Save value
            </button>
          </arkaa-drawer>
        </div>
      }
    </section>
  `,
})
export class GlobalIndicators {
  private readonly api = inject(GlobalIndicatorApi);
  protected readonly field = field;
  protected readonly groups = signal<{ module: string; indicators: IndicatorSummary[] }[]>([]);
  protected readonly selected = signal<IndicatorDetail | null>(null);
  protected readonly adding = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly drawerError = signal('');
  protected draft = { code: '', display: '', activeFrom: '', mapping: '', sortOrder: '' };

  constructor() {
    void this.search('');
  }

  protected async search(term: string) {
    this.groups.set(await this.api.listByModule(term));
  }

  protected async open(code: string) {
    this.message.set('');
    this.error.set('');
    this.selected.set(await this.api.get(code));
  }

  protected async add() {
    const indicator = this.selected();
    if (!indicator) return;
    const { code, display, activeFrom, mapping, sortOrder } = this.draft;
    if (!code.trim() || !display.trim()) {
      this.drawerError.set('Enter a code and a display text');
      return;
    }
    try {
      const detail = await this.api.addValue(indicator.code, {
        code,
        display: display.trim(),
        activeFrom: activeFrom || new Date().toISOString().slice(0, 10),
        mapping: mapping.trim() || null,
        ...(sortOrder.trim() ? { sortOrder: Number(sortOrder) } : {}),
      });
      this.selected.set(detail);
      this.drawerError.set('');
      this.adding.set(false);
      this.message.set('Value added.');
    } catch (e) {
      this.drawerError.set(indicatorErrorText(e));
    }
  }

  protected relabel(code: string, display: string) {
    return this.run((i) => this.api.relabel(i, code, display.trim()), 'Saved.');
  }

  protected move(code: string, step: -1 | 1) {
    const indicator = this.selected();
    if (!indicator) return;
    const order = moveCode(
      indicator.values.map((v) => v.code),
      code,
      step,
    );
    return this.run((i) => this.api.reorder(i, order), 'Order saved.');
  }

  protected deactivate(code: string) {
    return this.run((i) => this.api.deactivate(i, code), 'Value deactivated.');
  }

  private async run(action: (indicator: string) => Promise<IndicatorDetail>, done: string) {
    const indicator = this.selected();
    if (!indicator) return;
    this.message.set('');
    this.error.set('');
    try {
      this.selected.set(await action(indicator.code));
      this.message.set(done);
    } catch (e) {
      this.error.set(indicatorErrorText(e));
    }
  }
}
