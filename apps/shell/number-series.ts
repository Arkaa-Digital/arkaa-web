import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  type NewNumberSeries,
  type NumberSeries,
  NumberSeriesApi,
  NumberSeriesError,
  patternIssues,
  RESET_RULES,
  ShellSession,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';

const field = 'min-h-10 rounded border border-border bg-surface px-2';

const ISSUE_TEXT: Record<string, string> = {
  'no-sequence': 'Add one {SEQ:n} token',
  'repeated-sequence': 'Use {SEQ:n} only once',
  'invalid-sequence-width': 'Sequence width must be 1 to 12 digits',
  'unknown-token': 'Unknown token; use {TENANT} {FAC} {DEPT} {YYYY} {YY} {FY} {MM} {SEQ:n}',
  'bad-characters': 'A GST invoice number may use only letters, digits, / and -',
  'too-long': 'A GST invoice number can be at most 16 characters',
};

const RESET_LABEL: Record<string, string> = {
  NEVER: 'Never',
  YEARLY: 'Yearly',
  FINANCIAL_YEAR: 'Financial year (April)',
  MONTHLY: 'Monthly',
  DAILY: 'Daily',
};

const emptySeries = (): NewNumberSeries => ({
  code: '',
  module: '',
  pattern: '',
  scope: 'TENANT',
  resetRule: 'NEVER',
  gapFree: false,
  gstInvoice: false,
});

const errorText = (e: unknown) => {
  if (!(e instanceof NumberSeriesError)) return 'Could not save the series; try again';
  if (e.code === 'duplicate-code') return 'This code is already used in the tenant';
  if (e.code === 'pattern-locked') return 'A number was already issued in this period';
  return 'Check the fields and try again';
};

/** NUM-S01 number series: list, create and change the pattern of unused series. */
@Component({
  selector: 'arkaa-number-series',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Drawer],
  template: `
    <section class="grid max-w-5xl gap-6 p-6">
      <div class="flex items-center gap-4">
        <h1 class="text-page font-semibold">Number series</h1>
        @if (canEdit()) {
          <button type="button" class="ml-auto min-h-10 px-3" (click)="edit(null)">
            Add series
          </button>
        }
      </div>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <table class="text-left" aria-label="Number series">
        <thead>
          <tr>
            <th class="pr-4">Code</th>
            <th class="pr-4">Module</th>
            <th class="pr-4">Pattern</th>
            <th class="pr-4">Scope</th>
            <th class="pr-4">Reset</th>
            <th class="pr-4">Gap-free</th>
            <th class="pr-4">Last issued</th>
            @if (canEdit()) {
              <th>Actions</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (s of series(); track s.code) {
            <tr>
              <td>{{ s.code }}</td>
              <td>{{ s.module }}</td>
              <td class="tabular-nums">{{ s.pattern }}</td>
              <td>{{ s.scope }}</td>
              <td>{{ resetLabel[s.resetRule] }}</td>
              <td>{{ s.gapFree ? 'Yes' : 'No' }}</td>
              <td class="tabular-nums">{{ s.lastIssued ?? '-' }}</td>
              @if (canEdit()) {
                <td><button type="button" (click)="edit(s)">Edit</button></td>
              }
            </tr>
          }
        </tbody>
      </table>
      <arkaa-drawer [title]="editing() ? 'Edit series' : 'Add series'" [(open)]="drawerOpen">
        <form id="series" class="grid gap-3" (submit)="$event.preventDefault(); save()">
          <label class="grid gap-1">
            Series code
            <input
              [class]="field"
              [value]="draft().code"
              [readOnly]="!!editing()"
              (input)="patch({ code: $any($event.target).value })"
            />
          </label>
          <label class="grid gap-1">
            Owning module
            <input
              [class]="field"
              [value]="draft().module"
              [readOnly]="!!editing()"
              (input)="patch({ module: $any($event.target).value })"
            />
          </label>
          <label class="grid gap-1">
            Pattern
            <input
              [class]="field"
              [value]="draft().pattern"
              [readOnly]="!!locked()"
              (input)="patch({ pattern: $any($event.target).value })"
            />
          </label>
          @if (locked()) {
            <p>{{ locked() }}</p>
          }
          @for (issue of issues(); track issue) {
            <span role="alert">{{ issue }}</span>
          }
          <label class="grid gap-1">
            Scope
            <select
              [class]="field"
              [disabled]="!!editing()"
              (change)="patch({ scope: $any($event.target).value })"
            >
              @for (sc of scopes; track sc) {
                <option [value]="sc" [selected]="sc === draft().scope">{{ sc }}</option>
              }
            </select>
          </label>
          <label class="grid gap-1">
            Reset rule
            <select
              [class]="field"
              [disabled]="!!editing()"
              (change)="patch({ resetRule: $any($event.target).value })"
            >
              @for (r of resetRules; track r) {
                <option [value]="r" [selected]="r === draft().resetRule">
                  {{ resetLabel[r] }}
                </option>
              }
            </select>
          </label>
          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              [checked]="draft().gstInvoice"
              [disabled]="!!editing()"
              (change)="patch({ gstInvoice: $any($event.target).checked })"
            />
            GST invoice series
          </label>
          <p>Gap-free: {{ draft().gapFree ? 'Yes' : 'No' }} (set by the owning service)</p>
          @if (drawerError()) {
            <p role="alert">{{ drawerError() }}</p>
          }
        </form>
        <button
          drawer-actions
          type="submit"
          form="series"
          class="min-h-10 px-3"
          [disabled]="!!locked()"
        >
          Save series
        </button>
      </arkaa-drawer>
    </section>
  `,
})
export class NumberSeriesScreen {
  private readonly api = inject(NumberSeriesApi);
  private readonly session = inject(ShellSession);
  protected readonly field = field;
  protected readonly scopes = ['TENANT', 'FACILITY'];
  protected readonly resetRules = RESET_RULES;
  protected readonly resetLabel = RESET_LABEL;
  protected readonly series = signal<NumberSeries[]>([]);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal('');
  protected readonly editing = signal<NumberSeries | null>(null);
  protected readonly message = signal('');
  protected readonly draft = signal<NewNumberSeries>(emptySeries());
  protected readonly canEdit = computed(() => this.session.permissions().includes('CFG.NUM.EDIT'));
  /** BR-NUM-05: why the pattern cannot change, or empty when it can. */
  protected readonly locked = computed(() => {
    const last = this.editing()?.lastIssued;
    return last
      ? `The pattern is read-only: number ${last} was already issued in the current period.`
      : '';
  });
  /** BR-NUM-04 and the pattern grammar, as readable messages. */
  protected readonly issues = computed(() => {
    const d = this.draft();
    if (!d.pattern || this.locked()) return [];
    return patternIssues(d.pattern, d.gstInvoice).map((i) => ISSUE_TEXT[i] ?? i);
  });

  constructor() {
    void this.load();
  }

  protected patch(change: Partial<NewNumberSeries>) {
    this.draft.update((d) => ({ ...d, ...change }));
  }

  protected edit(s: NumberSeries | null) {
    if (!this.canEdit()) return;
    this.draft.set(s ? { ...s } : emptySeries());
    this.editing.set(s);
    this.drawerError.set('');
    this.drawerOpen.set(true);
  }

  protected async save() {
    if (this.locked()) return;
    const d = this.draft();
    if (!d.code.trim() || !d.module.trim()) {
      this.drawerError.set('Enter a series code and its owning module');
      return;
    }
    if (patternIssues(d.pattern, d.gstInvoice).length) {
      this.drawerError.set('Fix the pattern first');
      return;
    }
    const current = this.editing();
    try {
      const saved = current
        ? await this.api.changePattern(current.code, d.pattern)
        : await this.api.create(d);
      this.drawerOpen.set(false);
      this.message.set(`Series ${saved.code} saved.`);
      await this.load();
    } catch (e) {
      this.drawerError.set(errorText(e));
    }
  }

  private async load() {
    this.series.set(await this.api.list());
  }
}
