import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { type ControlValueAccessor, NgControl } from '@angular/forms';
import { Field, controlClasses, followControl } from '../form/field';
import { Icon } from '../primitives/icon';
import { POPOVER_MOTION } from '../primitives/motion';
import { menuIndex, typeahead } from '../primitives/menu-keys';
import {
  SEARCH_ABOVE,
  type SelectOption,
  choose,
  filterOptions,
  firstEnabled,
} from './select-options';

const BELOW: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];
const OPEN_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Enter', ' ']);
let nextId = 0;
const printable = (event: KeyboardEvent) =>
  event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;

/**
 * Kit select (standard 04 §4): a select-only combobox with a CDK overlay list of 32 px options,
 * up to eight visible, type-ahead, and a search box inside when there are more than ten options.
 * `multiple` holds a list and shows the choices as chips. Use inside `arkaa-field` with a form
 * control: the value is the chosen option's `value` (or a list of them), null when none.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-select',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, Icon],
  host: { class: 'block' },
  template: `
    <div
      #trigger
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      role="combobox"
      aria-haspopup="listbox"
      [class]="triggerClasses"
      [id]="field?.id ?? listId + '-trigger'"
      [attr.tabindex]="disabled() ? -1 : 0"
      [attr.aria-labelledby]="field ? field.id + '-label' : null"
      [attr.aria-label]="field ? null : label()"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="listId"
      [attr.aria-activedescendant]="open() && !searchable() ? activeId() : null"
      [attr.aria-describedby]="field?.describedBy()"
      [attr.aria-invalid]="field?.error() ? true : null"
      [attr.aria-required]="field?.required() || null"
      [attr.aria-disabled]="disabled() || null"
      (click)="toggle()"
      (keydown)="triggerKey($event)"
      (blur)="left()"
    >
      @if (multiple() && chosen().length) {
        <span class="flex min-w-0 flex-1 gap-1 overflow-hidden">
          @for (option of chosen(); track option.value) {
            <span
              class="inline-flex h-5 shrink-0 items-center rounded-control bg-accent-soft px-1.5 text-caption text-accent-text"
              >{{ option.label }}</span
            >
          }
        </span>
      } @else if (chosen().length) {
        <span class="min-w-0 flex-1 truncate">{{ chosen()[0]?.label }}</span>
      } @else {
        <span class="min-w-0 flex-1 truncate text-text-subtle">{{ placeholder() }}</span>
      }
      <arkaa-icon
        name="chevron-down"
        [size]="16"
        class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-text-muted"
      />
    </div>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayWidth]="width()"
      (overlayOutsideClick)="close(false)"
      (detach)="close(true)"
      (attach)="attached()"
    >
      <div
        class="w-full rounded-card border border-border bg-surface p-1 text-body text-text shadow-raised"
        [class]="motion"
      >
        @if (searchable()) {
          <input
            #searchBox
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            autocomplete="off"
            placeholder="Search"
            [attr.aria-label]="'Search ' + name()"
            [attr.aria-controls]="listId"
            [attr.aria-activedescendant]="activeId()"
            [class]="searchClasses"
            [value]="query()"
            (input)="search($event)"
            (keydown)="listKey($event)"
          />
        }
        <ul
          role="listbox"
          tabindex="-1"
          class="m-0 max-h-64 list-none overflow-y-auto p-0"
          [id]="listId"
          [attr.aria-label]="name()"
          [attr.aria-multiselectable]="multiple() || null"
          (click)="clicked($event)"
          (keydown)="listKey($event)"
        >
          @for (row of rows(); track row.option.value; let i = $index) {
            <li
              role="option"
              class="flex h-8 cursor-pointer items-center gap-2 rounded-control px-2 aria-disabled:cursor-not-allowed aria-disabled:text-text-subtle"
              [class.bg-row-hover]="i === active()"
              [id]="listId + '-' + i"
              [attr.data-index]="i"
              [attr.aria-selected]="row.selected"
              [attr.aria-disabled]="row.option.disabled || null"
              (mousemove)="active.set(i)"
            >
              <span class="min-w-0 flex-1 truncate">{{ row.option.label }}</span>
              @if (row.selected) {
                <arkaa-icon name="check" [size]="16" class="text-primary" />
              }
            </li>
          } @empty {
            <li role="presentation" class="flex h-8 items-center px-2 text-text-muted">
              No matches
            </li>
          }
        </ul>
      </div>
    </ng-template>
  `,
})
export class Select implements ControlValueAccessor {
  readonly options = input<readonly SelectOption[]>([]);
  readonly multiple = input(false);
  readonly placeholder = input('Select');
  /** Accessible name when the select is not inside `arkaa-field`. */
  readonly label = input<string>();

  protected readonly field = inject(Field, { optional: true });
  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');

  protected readonly listId = `arkaa-select-${nextId++}`;
  protected readonly positions = BELOW;
  protected readonly motion = POPOVER_MOTION;
  protected readonly triggerClasses =
    `${controlClasses('input')} relative flex cursor-pointer items-center gap-1 pr-8 text-left ` +
    'aria-disabled:cursor-not-allowed aria-disabled:bg-surface-muted aria-disabled:text-text-subtle';
  protected readonly searchClasses = `${controlClasses('input')} mb-1 h-(--size-control-small)`;
  protected readonly open = signal(false);
  protected readonly disabled = signal(false);
  protected readonly query = signal('');
  protected readonly active = signal(-1);
  protected readonly width = signal(0);
  protected readonly selectedValues = signal<string[]>([]);
  protected readonly searchable = computed(() => this.options().length > SEARCH_ABOVE);
  protected readonly shown = computed(() => filterOptions(this.options(), this.query()));
  protected readonly rows = computed(() =>
    this.shown().map((option) => ({
      option,
      selected: this.selectedValues().includes(option.value),
    })),
  );
  protected readonly chosen = computed(() =>
    this.selectedValues()
      .map((value) => this.options().find((option) => option.value === value))
      .filter((option): option is SelectOption => !!option),
  );
  protected readonly activeId = computed(() =>
    this.active() >= 0 ? `${this.listId}-${this.active()}` : null,
  );
  protected readonly name = computed(() => this.field?.label() ?? this.label() ?? 'Options');

  private onChange: (value: string | string[] | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private readonly sync = followControl(this.field, this.ngControl);

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;
  }

  writeValue(value: string | string[] | null): void {
    this.selectedValues.set(Array.isArray(value) ? [...value] : value == null ? [] : [value]);
  }
  registerOnChange(fn: (value: string | string[] | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
    if (disabled) this.close(false);
  }

  protected toggle() {
    if (this.open()) this.close(true);
    else this.show();
  }

  protected triggerKey(event: KeyboardEvent) {
    if (this.disabled()) return;
    if (this.open()) {
      if (this.searchable() && printable(event)) {
        // Keys typed before the search box takes focus still reach the search.
        event.preventDefault();
        this.query.update((text) => text + event.key);
        this.active.set(firstEnabled(this.shown()));
        this.searchBox()?.nativeElement.focus();
        return;
      }
      this.listKey(event);
      return;
    }
    if (OPEN_KEYS.has(event.key) || (event.altKey && event.key === 'ArrowDown')) {
      event.preventDefault();
      this.show();
    } else if (event.key === 'Backspace' && this.multiple() && this.selectedValues().length) {
      event.preventDefault();
      this.commit(this.selectedValues().slice(0, -1));
    } else if (printable(event)) {
      event.preventDefault();
      this.show(event.key);
    }
  }

  protected listKey(event: KeyboardEvent) {
    const options = this.shown();
    const moved = menuIndex(event.key, this.active(), options);
    if (moved !== null) {
      event.preventDefault();
      this.moveTo(moved);
      return;
    }
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        this.pickIndex(this.active());
        return;
      case ' ':
        if (this.searchable()) return;
        event.preventDefault();
        this.pickIndex(this.active());
        return;
      case 'Escape':
        event.preventDefault();
        this.close(true);
        return;
      case 'Tab':
        // Focus goes back to the select first, so Tab then moves on to the next field.
        this.close(true);
        return;
    }
    if (!this.searchable()) {
      const found = typeahead(event.key, this.active(), options);
      if (found !== null) this.moveTo(found);
    }
  }

  protected search(event: Event) {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(firstEnabled(this.shown()));
  }

  protected clicked(event: MouseEvent) {
    const item = (event.target as HTMLElement).closest<HTMLElement>('[data-index]');
    if (item) this.pickIndex(Number(item.dataset['index']));
  }

  protected attached() {
    queueMicrotask(() => {
      const box = this.searchBox()?.nativeElement;
      if (box) {
        box.focus();
        box.setSelectionRange(box.value.length, box.value.length);
      }
      this.scrollActive();
    });
  }

  protected left() {
    if (this.open()) return;
    this.onTouched();
    this.sync();
  }

  protected close(returnFocus: boolean) {
    if (!this.open()) return;
    this.open.set(false);
    this.query.set('');
    this.onTouched();
    this.sync();
    if (returnFocus) this.trigger().nativeElement.focus();
  }

  private show(typed?: string) {
    if (this.disabled()) return;
    this.width.set(this.trigger().nativeElement.getBoundingClientRect().width);
    const options = this.options();
    const selected = options.findIndex((o) => o.value === this.selectedValues()[0]);
    if (typed && this.searchable()) {
      this.query.set(typed);
      this.active.set(firstEnabled(this.shown()));
    } else if (typed) {
      this.query.set('');
      this.active.set(
        typeahead(typed, selected, options) ?? Math.max(selected, firstEnabled(options)),
      );
    } else {
      this.query.set('');
      this.active.set(selected >= 0 ? selected : firstEnabled(options));
    }
    this.open.set(true);
  }

  private moveTo(index: number) {
    this.active.set(index);
    this.scrollActive();
  }

  private scrollActive() {
    const id = this.activeId();
    if (id) this.document?.getElementById(id)?.scrollIntoView({ block: 'nearest' });
  }

  private pickIndex(index: number) {
    const option = this.shown()[index];
    if (!option || option.disabled) return;
    this.commit(choose(this.selectedValues(), option.value, this.multiple()));
    if (!this.multiple()) this.close(true);
  }

  private commit(values: string[]) {
    this.selectedValues.set(values);
    this.onChange(this.multiple() ? values : (values[0] ?? null));
  }
}
