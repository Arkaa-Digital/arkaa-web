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
  type OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { type ControlValueAccessor, NgControl, type ValidationErrors } from '@angular/forms';
import { Field, controlClasses, followControl } from '../form/field';
import { Icon } from '../primitives/icon';
import { POPOVER_MOTION } from '../primitives/motion';
import {
  displayDate,
  isoFromDisplay,
  isoParts,
  maskDate,
  monthGrid,
  shiftIso,
  todayIso,
} from './date-text';

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });
const WEEKDAYS = [
  ['Mo', 'Monday'],
  ['Tu', 'Tuesday'],
  ['We', 'Wednesday'],
  ['Th', 'Thursday'],
  ['Fr', 'Friday'],
  ['Sa', 'Saturday'],
  ['Su', 'Sunday'],
] as const;
const BELOW: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];
const DAY_STEPS: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Caret position in `masked` just after the `digits`-th digit, so typing in the middle works. */
export function caretAfterDigits(masked: string, digits: number): number {
  if (digits <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < masked.length; i++) {
    if (/\d/.test(masked.charAt(i)) && ++seen === digits) return i + 1;
  }
  return masked.length;
}

/**
 * Kit date field (standard 04 §4): shows DD-MM-YYYY, accepts typing (`05122026` reads
 * `05-12-2026`), a calendar popover with Today, and holds an ISO date (`2026-12-05`) or null.
 * Use inside `arkaa-field` with a form control; an incomplete or impossible date is an error.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-date-input',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, Icon],
  host: { class: 'block' },
  template: `
    <div class="relative" cdkOverlayOrigin #origin="cdkOverlayOrigin">
      <input
        #text
        type="text"
        inputmode="numeric"
        autocomplete="off"
        placeholder="DD-MM-YYYY"
        maxlength="10"
        [class]="inputClasses"
        [id]="field?.id"
        [attr.aria-describedby]="field?.describedBy()"
        [attr.aria-invalid]="field?.error() ? true : null"
        [attr.aria-required]="field?.required() || null"
        [value]="shown()"
        [disabled]="disabled()"
        [readOnly]="readonly()"
        (input)="typed(text)"
        (blur)="left()"
        (keydown.alt.arrowdown)="openCalendar($event)"
        (keydown.escape)="close(true)"
      />
      @if (!readonly()) {
        <button
          type="button"
          class="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-control text-text-muted transition-colors duration-(--motion-instant) hover:bg-row-hover hover:text-text disabled:cursor-not-allowed disabled:hover:bg-transparent"
          [attr.aria-label]="calendarLabel()"
          [attr.title]="calendarLabel()"
          aria-haspopup="dialog"
          [attr.aria-expanded]="open()"
          [disabled]="disabled()"
          (click)="open() ? close(false) : openCalendar()"
        >
          <arkaa-icon name="calendar" [size]="16" />
        </button>
      }
    </div>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      (overlayOutsideClick)="close(false)"
      (detach)="close(true)"
      (attach)="focusDay()"
    >
      <div
        role="dialog"
        tabindex="-1"
        aria-modal="false"
        [attr.aria-label]="calendarLabel()"
        class="w-[264px] rounded-card border border-border bg-surface p-3 text-body text-text shadow-raised"
        [class]="motion"
        (keydown.escape)="close(true)"
      >
        <div class="mb-2 flex items-center justify-between">
          <button
            type="button"
            class="inline-flex size-7 items-center justify-center rounded-control hover:bg-row-hover"
            aria-label="Previous month"
            title="Previous month"
            (click)="moveMonth(-1)"
          >
            <arkaa-icon name="chevron-left" [size]="16" />
          </button>
          <span class="text-section font-semibold" aria-live="polite">{{ monthTitle() }}</span>
          <button
            type="button"
            class="inline-flex size-7 items-center justify-center rounded-control hover:bg-row-hover"
            aria-label="Next month"
            title="Next month"
            (click)="moveMonth(1)"
          >
            <arkaa-icon name="chevron-right" [size]="16" />
          </button>
        </div>
        <div role="grid" [attr.aria-label]="monthTitle()">
          <div role="row" class="grid grid-cols-7">
            @for (weekday of weekdays; track weekday[0]) {
              <span
                role="columnheader"
                [attr.aria-label]="weekday[1]"
                class="flex h-7 items-center justify-center text-caption text-text-muted"
                >{{ weekday[0] }}</span
              >
            }
          </div>
          @for (week of weeks(); track $index) {
            <div role="row" class="grid grid-cols-7">
              @for (day of week; track day.iso) {
                <span role="gridcell" [attr.aria-selected]="day.iso === value()">
                  <button
                    type="button"
                    class="flex h-8 w-full items-center justify-center rounded-control tabular-nums transition-colors duration-(--motion-instant) hover:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    [class.text-text-subtle]="!day.inMonth"
                    [class.font-semibold]="day.iso === today()"
                    [class.bg-primary!]="day.iso === value()"
                    [class.text-primary-contrast!]="day.iso === value()"
                    [attr.data-iso]="day.iso"
                    [attr.aria-label]="day.label"
                    [attr.aria-current]="day.iso === today() ? 'date' : null"
                    [tabindex]="day.iso === focused() ? 0 : -1"
                    (click)="pick(day.iso)"
                    (keydown)="gridKey($event)"
                  >
                    {{ day.day }}
                  </button>
                </span>
              }
            </div>
          }
        </div>
        <div class="mt-2 flex justify-end border-t border-border pt-2">
          <button
            type="button"
            class="h-(--size-control-small) rounded-control px-2 font-medium text-primary hover:bg-row-hover"
            (click)="pick(today())"
            (keydown.tab)="close(true)"
          >
            Today
          </button>
        </div>
      </div>
    </ng-template>
  `,
})
export class DateInput implements ControlValueAccessor, OnInit {
  /** Name used for the calendar button, e.g. "Choose date of visit". */
  readonly label = input<string>();
  readonly readonly = input(false);

  protected readonly field = inject(Field, { optional: true });
  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly textInput = viewChild.required<ElementRef<HTMLInputElement>>('text');

  protected readonly inputClasses = `${controlClasses('input')} pr-9 tabular-nums`;
  protected readonly positions = BELOW;
  protected readonly motion = POPOVER_MOTION;
  protected readonly weekdays = WEEKDAYS;
  protected readonly shown = signal('');
  protected readonly value = signal<string | null>(null);
  protected readonly disabled = signal(false);
  protected readonly open = signal(false);
  protected readonly today = signal(todayIso());
  /** The day that holds keyboard focus in the calendar. */
  protected readonly focused = signal(todayIso());
  protected readonly weeks = computed(() => {
    const [y, m] = isoParts(this.focused());
    return monthGrid(y, m).map((week) =>
      week.map((day) => ({ ...day, label: DAY.format(utc(day.iso)) })),
    );
  });
  protected readonly monthTitle = computed(() => MONTH.format(utc(this.focused())));
  protected readonly calendarLabel = computed(
    () => `Choose ${(this.label() ?? this.field?.label() ?? 'date').toLocaleLowerCase()}`,
  );

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private readonly sync = followControl(this.field, this.ngControl);

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;
  }

  ngOnInit() {
    const control = this.ngControl?.control;
    if (!control) return;
    control.addValidators(this.validate);
    control.updateValueAndValidity({ emitEvent: false });
  }

  /** An incomplete or impossible date typed into the field. */
  readonly validate = (): ValidationErrors | null =>
    this.shown() && !isoFromDisplay(this.shown())
      ? { date: 'Enter a real date as DD-MM-YYYY' }
      : null;

  writeValue(value: string | null): void {
    const text = displayDate(value);
    this.value.set(text ? value : null);
    this.shown.set(text);
  }
  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected typed(element: HTMLInputElement) {
    const caret = element.selectionStart ?? element.value.length;
    const digitsBefore = element.value.slice(0, caret).replace(/\D/g, '').length;
    const masked = maskDate(element.value);
    element.value = masked;
    const position = caretAfterDigits(masked, digitsBefore);
    element.setSelectionRange(position, position);
    this.shown.set(masked);
    this.commit(isoFromDisplay(masked));
  }

  protected left() {
    if (this.open()) return;
    this.onTouched();
    this.sync();
  }

  protected openCalendar(event?: Event) {
    event?.preventDefault();
    if (this.disabled() || this.readonly()) return;
    this.today.set(todayIso());
    this.focused.set(this.value() ?? this.today());
    this.open.set(true);
  }

  protected close(returnFocus: boolean) {
    if (!this.open()) return;
    this.open.set(false);
    this.onTouched();
    this.sync();
    if (returnFocus) this.textInput().nativeElement.focus();
  }

  protected pick(iso: string) {
    this.shown.set(displayDate(iso));
    this.commit(iso);
    this.close(true);
  }

  protected moveMonth(step: number) {
    const [y, m, d] = isoParts(this.focused());
    const target = new Date(Date.UTC(y, m - 1 + step, 1));
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
    target.setUTCDate(Math.min(d, last.getUTCDate()));
    this.focused.set(target.toISOString().slice(0, 10));
  }

  protected gridKey(event: KeyboardEvent) {
    const step = DAY_STEPS[event.key];
    if (step !== undefined) this.focused.set(shiftIso(this.focused(), step));
    else if (event.key === 'PageUp') this.moveMonth(-1);
    else if (event.key === 'PageDown') this.moveMonth(1);
    else return;
    event.preventDefault();
    this.focusDay();
  }

  protected focusDay() {
    queueMicrotask(() =>
      this.document
        ?.querySelector<HTMLButtonElement>(`.cdk-overlay-container [data-iso="${this.focused()}"]`)
        ?.focus(),
    );
  }

  private commit(iso: string | null) {
    this.value.set(iso);
    this.onChange(iso);
  }
}
