import { CdkDrag, type CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IdleSession, type IndicatorValue, indicatorErrorText, moveCode } from '@arkaa/core';
import {
  Button,
  Drawer,
  Field,
  FieldInput,
  Icon,
  Menu,
  PageHeader,
  StatusChip,
  Toasts,
} from '@arkaa/ui';
import { GlobalIndicatorsStore } from '../data-access';
import { dropOrder, indicatorItems, ordinal, valueActions } from './global-indicators-view';

/** Draft key of the "Add value" form for the idle sign-out (BR-SHL-02). */
export const ADD_VALUE_DRAFT = 'global-indicator-value';
type ValueDraft = {
  code: string;
  display: string;
  activeFrom: string;
  mapping: string;
  sortOrder: string;
};
const emptyDraft = (): ValueDraft => ({
  code: '',
  display: '',
  activeFrom: '',
  mapping: '',
  sortOrder: '',
});

/** MDM-S01/S02 Global Indicators per DOC-007 06 (BR-MDM-01): drag to reorder, inline edit. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-global-indicators',
  imports: [
    Button,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    Drawer,
    Field,
    FieldInput,
    Icon,
    Menu,
    PageHeader,
    ReactiveFormsModule,
    StatusChip,
  ],
  template: `
    <arkaa-page-header
      title="Masters"
      description="Global Indicators: the choice lists used on every form."
    />
    <div
      class="grid grid-cols-[260px_1fr] items-start gap-4 max-[1100px]:grid-cols-[200px_1fr] max-[640px]:grid-cols-1"
    >
      <nav
        aria-label="Global Indicators"
        class="overflow-hidden rounded-card border border-border bg-surface"
      >
        <ul class="m-0 list-none p-0">
          @for (item of items(); track item.code) {
            <li class="border-b border-border last:border-b-0">
              <button
                arkaaButton
                variant="quiet"
                type="button"
                class="h-auto! w-full flex-col! items-start! gap-0! rounded-none! px-3.5! py-2.5! text-left font-normal! aria-pressed:shadow-[inset_3px_0_0_var(--color-primary)]"
                [attr.aria-pressed]="item.code === selected()?.code"
                (click)="open(item.code)"
              >
                <span class="text-text">{{ item.name }}</span>
                <span class="text-caption text-text-muted">{{ item.detail }}</span>
              </button>
            </li>
          }
        </ul>
      </nav>

      @if (selected(); as indicator) {
        <section
          class="rounded-card border border-border bg-surface"
          aria-labelledby="indicator-title"
        >
          <div class="flex items-center gap-3 border-b border-border px-4 py-3">
            <h2 id="indicator-title" class="m-0 mr-auto text-section font-semibold">
              {{ indicator.name }}
            </h2>
            <button arkaaButton type="button" (click)="startAdding()">
              <arkaa-icon name="add" [size]="18" />Add value
            </button>
          </div>
          <div
            aria-hidden="true"
            class="grid grid-cols-[40px_1fr_180px_180px] gap-3 border-b border-border bg-beige px-4 py-2.5 text-dense font-semibold text-text-muted max-[640px]:grid-cols-[32px_1fr_auto]"
          >
            <span></span><span>Value</span><span>Status</span>
            <span class="max-[640px]:hidden"></span>
          </div>
          <ol
            cdkDropList
            class="m-0 list-none p-0"
            [attr.aria-label]="indicator.name + ' values'"
            (cdkDropListDropped)="drop($event)"
          >
            @for (row of rows(); track row.value.code) {
              <li
                cdkDrag
                [cdkDragDisabled]="editing() !== null"
                class="grid min-h-[55px] grid-cols-[40px_1fr_180px_180px] items-center gap-3 border-b border-border bg-surface px-4 py-2 hover:bg-row-hover max-[640px]:grid-cols-[32px_1fr_auto]"
              >
                <span
                  cdkDragHandle
                  aria-hidden="true"
                  class="cursor-grab text-text-muted"
                  [title]="'Drag to move ' + row.value.display"
                >
                  <arkaa-icon name="grip" [size]="18" />
                </span>
                @if (editing() === row.value.code) {
                  <input
                    arkaaInput
                    class="max-w-60"
                    [attr.aria-label]="'Display text for ' + row.value.display"
                    [value]="editText()"
                    (input)="editText.set($any($event.target).value)"
                    (keydown.enter)="saveEdit(row.value)"
                  />
                } @else {
                  <span class="min-w-0">{{ row.value.display }}</span>
                }
                <span class="max-[640px]:col-start-2 max-[640px]:row-start-2">
                  <arkaa-status-chip [tone]="row.value.active ? 'done' : 'neutral'">{{
                    row.status
                  }}</arkaa-status-chip>
                </span>
                <span class="flex justify-end gap-2">
                  @if (editing() === row.value.code) {
                    <button
                      arkaaButton
                      variant="secondary"
                      size="compact"
                      type="button"
                      (click)="editing.set(null)"
                    >
                      Cancel
                    </button>
                    <button arkaaButton size="compact" type="button" (click)="saveEdit(row.value)">
                      Save
                    </button>
                  } @else {
                    <arkaa-menu
                      variant="quiet"
                      size="compact"
                      align="end"
                      [iconOnly]="true"
                      [label]="'Actions for ' + row.value.display"
                      [items]="row.actions"
                      (selected)="act($event, row.value, row.index)"
                    >
                      <arkaa-icon arkaaMenuTrigger name="more" [size]="18" />
                    </arkaa-menu>
                  }
                </span>
              </li>
            }
          </ol>
          <p class="m-0 px-4 py-3 text-dense text-text-muted">
            Drag a row to change the order shown on forms, or use Move up and Move down in its menu.
          </p>
        </section>
      } @else {
        <p
          class="m-0 rounded-card border border-border bg-surface p-10 text-center text-text-muted"
        >
          Choose a list to see its values.
        </p>
      }
    </div>

    <arkaa-drawer title="Add value" [(open)]="adding">
      <form id="add-value" class="grid gap-3.5" [formGroup]="draft" (ngSubmit)="add()">
        <arkaa-field label="Display text" [required]="true">
          <input arkaaInput formControlName="display" />
        </arkaa-field>
        <arkaa-field
          label="Code"
          [required]="true"
          hint="Stored in records; it cannot change later"
        >
          <input arkaaInput formControlName="code" />
        </arkaa-field>
        <arkaa-field label="Active from" hint="Leave empty to start today">
          <input arkaaInput type="date" formControlName="activeFrom" />
        </arkaa-field>
        <arkaa-field label="Position" hint="Optional; 1 puts it first">
          <input arkaaInput type="number" min="1" step="1" formControlName="sortOrder" />
        </arkaa-field>
        <arkaa-field label="Standard code" hint="Optional, for example a national code">
          <input arkaaInput formControlName="mapping" />
        </arkaa-field>
        @if (drawerError()) {
          <p role="alert" class="m-0 text-caption text-error">{{ drawerError() }}</p>
        }
      </form>
      <button
        drawer-actions
        arkaaButton
        variant="secondary"
        type="button"
        (click)="adding.set(false)"
      >
        Cancel
      </button>
      <button drawer-actions arkaaButton type="submit" form="add-value">Add value</button>
    </arkaa-drawer>
  `,
})
export class GlobalIndicators {
  private readonly store = inject(GlobalIndicatorsStore);
  private readonly toasts = inject(Toasts);
  private readonly idle = inject(IdleSession);
  private readonly fb = new FormBuilder().nonNullable;
  protected readonly selected = this.store.selected;
  protected readonly items = computed(() => indicatorItems(this.store.groups()));
  protected readonly adding = signal(false);
  protected readonly drawerError = signal('');
  /** Code of the value being edited inline, or null. */
  protected readonly editing = signal<string | null>(null);
  protected readonly editText = signal('');
  protected readonly draft = this.fb.group({
    code: ['', Validators.required],
    display: ['', Validators.required],
    activeFrom: [''],
    mapping: [''],
    sortOrder: [''],
  });
  /** Values with their status text and row menu (no template method calls, §3.2). */
  protected readonly rows = computed(() => {
    const values = this.selected()?.values ?? [];
    return values.map((value, index) => ({
      value,
      index,
      status: `${value.active ? 'Active' : 'Inactive'}${value.locked ? ' · system' : ''}`,
      actions: valueActions(value, index, values.length),
    }));
  });

  constructor() {
    void this.restore();
    // While the drawer is open its values are kept on the device at idle sign-out.
    effect((onCleanup) => {
      if (!this.adding()) return;
      const indicator = untracked(this.selected)?.code;
      onCleanup(
        this.idle.register(ADD_VALUE_DRAFT, () => ({ indicator, ...this.draft.getRawValue() })),
      );
    });
  }

  protected startAdding() {
    this.draft.reset(emptyDraft());
    this.drawerError.set('');
    this.adding.set(true);
  }

  /** Reopens the "Add value" form with the values kept at the last idle sign-out. */
  private async restore() {
    await this.store.search('');
    const kept = this.idle.claim(ADD_VALUE_DRAFT) as
      ({ indicator?: string } & Partial<ValueDraft>) | undefined;
    if (!kept?.indicator) {
      const first = this.items()[0];
      if (first && !this.selected()) await this.open(first.code);
      return;
    }
    await this.open(kept.indicator);
    const { code, display, activeFrom, mapping, sortOrder } = { ...emptyDraft(), ...kept };
    this.draft.reset({ code, display, activeFrom, mapping, sortOrder });
    this.adding.set(true);
  }

  protected async open(code: string) {
    this.editing.set(null);
    await this.store.open(code);
  }

  protected async add() {
    if (!this.selected()) return;
    if (this.draft.invalid) {
      this.draft.markAllAsTouched();
      return;
    }
    const { code, display, activeFrom, mapping, sortOrder } = this.draft.getRawValue();
    try {
      await this.store.addValue({
        code,
        display: display.trim(),
        activeFrom: activeFrom || new Date().toISOString().slice(0, 10),
        mapping: mapping.trim() || null,
        ...(String(sortOrder).trim() ? { sortOrder: Number(sortOrder) } : {}),
      });
      this.drawerError.set('');
      this.adding.set(false);
      this.toasts.show('success', `"${display.trim()}" added`);
    } catch (e) {
      this.drawerError.set(indicatorErrorText(e));
    }
  }

  protected act(action: string, value: IndicatorValue, index: number) {
    switch (action) {
      case 'edit':
        this.editText.set(value.display);
        this.editing.set(value.code);
        return;
      case 'up':
      case 'down':
        return this.reorder(
          moveCode(this.codes(), value.code, action === 'up' ? -1 : 1),
          value.display,
          index + (action === 'up' ? 0 : 2),
        );
      default:
        return this.run(() => this.store.deactivate(value.code), `"${value.display}" deactivated`);
    }
  }

  protected async saveEdit(value: IndicatorValue) {
    const text = this.editText().trim();
    await this.run(() => this.store.relabel(value.code, text), 'Value saved');
    if (this.selected()?.values.some((v) => v.code === value.code && v.display === text)) {
      this.editing.set(null);
    }
  }

  protected drop(event: CdkDragDrop<unknown>) {
    const values = this.selected()?.values ?? [];
    if (event.previousIndex === event.currentIndex) return;
    const moved = values[event.previousIndex];
    if (!moved) return;
    return this.reorder(
      dropOrder(values, event.previousIndex, event.currentIndex),
      moved.display,
      event.currentIndex + 1,
    );
  }

  private reorder(codes: string[], display: string, position: number) {
    return this.run(
      () => this.store.reorder(codes),
      `Value saved: "${display}" is now ${ordinal(position)} in the list`,
    );
  }

  private codes() {
    return (this.selected()?.values ?? []).map((v) => v.code);
  }

  private async run(action: () => Promise<void>, done: string) {
    if (!this.selected()) return;
    try {
      await action();
      this.toasts.show('success', done);
    } catch (e) {
      this.toasts.show('error', indicatorErrorText(e));
    }
  }
}
