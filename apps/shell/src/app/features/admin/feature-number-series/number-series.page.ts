import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map } from 'rxjs';
import {
  type NewNumberSeries,
  type NumberSeries,
  NumberSeriesError,
  patternIssues,
  RESET_RULES,
  ShellSession,
} from '@arkaa/core';
import { Drawer } from '@arkaa/ui';
import { NumberSeriesStore } from '../data-access';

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

type SeriesForm = { [K in keyof NewNumberSeries]: FormControl<NewNumberSeries[K]> };

const emptySeries = (): NewNumberSeries => ({
  code: '',
  module: '',
  pattern: '',
  scope: 'TENANT',
  resetRule: 'NEVER',
  gapFree: false,
  gstInvoice: false,
});

const pick = (s: NumberSeries): NewNumberSeries => ({
  code: s.code,
  module: s.module,
  pattern: s.pattern,
  scope: s.scope,
  resetRule: s.resetRule,
  gapFree: s.gapFree,
  gstInvoice: s.gstInvoice,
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
  imports: [Drawer, ReactiveFormsModule],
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
        <form id="series" class="grid gap-3" [formGroup]="form" (ngSubmit)="save()">
          <label class="grid gap-1">
            Series code
            <input [class]="field" formControlName="code" [readOnly]="!!editing()" />
          </label>
          <label class="grid gap-1">
            Owning module
            <input [class]="field" formControlName="module" [readOnly]="!!editing()" />
          </label>
          <label class="grid gap-1">
            Pattern
            <input [class]="field" formControlName="pattern" [readOnly]="!!locked()" />
          </label>
          @if (locked()) {
            <p>{{ locked() }}</p>
          }
          @for (issue of issues(); track issue) {
            <span role="alert">{{ issue }}</span>
          }
          <label class="grid gap-1">
            Scope
            <select [class]="field" formControlName="scope">
              @for (sc of scopes; track sc) {
                <option [value]="sc">{{ sc }}</option>
              }
            </select>
          </label>
          <label class="grid gap-1">
            Reset rule
            <select [class]="field" formControlName="resetRule">
              @for (r of resetRules; track r) {
                <option [value]="r">
                  {{ resetLabel[r] }}
                </option>
              }
            </select>
          </label>
          <label class="flex items-center gap-2">
            <input type="checkbox" formControlName="gstInvoice" />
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
  private readonly store = inject(NumberSeriesStore);
  private readonly session = inject(ShellSession);
  protected readonly field = field;
  protected readonly scopes = ['TENANT', 'FACILITY'];
  protected readonly resetRules = RESET_RULES;
  protected readonly resetLabel = RESET_LABEL;
  /** Entity state comes from the admin domain store, never held here. */
  protected readonly series = this.store.series;
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal('');
  protected readonly editing = signal<NumberSeries | null>(null);
  protected readonly message = signal('');
  /** Typed reactive form for the drawer (frontend standard §§3 and 8). */
  protected readonly form = new FormGroup<SeriesForm>({
    code: new FormControl('', { nonNullable: true, validators: Validators.required }),
    module: new FormControl('', { nonNullable: true, validators: Validators.required }),
    pattern: new FormControl('', { nonNullable: true, validators: Validators.required }),
    scope: new FormControl<NewNumberSeries['scope']>('TENANT', { nonNullable: true }),
    resetRule: new FormControl<NewNumberSeries['resetRule']>('NEVER', { nonNullable: true }),
    gapFree: new FormControl(false, { nonNullable: true }),
    gstInvoice: new FormControl(false, { nonNullable: true }),
  });
  /** Current form value, including fields that are fixed while editing. */
  protected readonly draft = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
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
    void this.store.load();
  }

  protected edit(s: NumberSeries | null) {
    if (!this.canEdit()) return;
    this.editing.set(s);
    const fixed = ['scope', 'resetRule', 'gstInvoice'] as const;
    for (const name of fixed) {
      if (s) this.form.controls[name].disable({ emitEvent: false });
      else this.form.controls[name].enable({ emitEvent: false });
    }
    this.form.reset(s ? pick(s) : emptySeries());
    this.drawerError.set('');
    this.drawerOpen.set(true);
  }

  protected async save() {
    if (this.locked()) return;
    const d = this.form.getRawValue();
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
        ? await this.store.changePattern(current.code, d.pattern)
        : await this.store.create(d);
      this.drawerOpen.set(false);
      this.message.set(`Series ${saved.code} saved.`);
    } catch (e) {
      this.drawerError.set(errorText(e));
    }
  }
}
