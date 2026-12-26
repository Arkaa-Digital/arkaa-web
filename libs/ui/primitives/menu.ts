import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Button } from './button';
import { Icon } from './icon';
import { MENU_MOTION } from './motion';
import { type MenuKeyItem, menuAlign, menuIndex, typeahead } from './menu-keys';
import type { IconName } from './icons';
import type { ButtonVariant } from './variants';

export interface MenuItem extends MenuKeyItem {
  id: string;
  danger?: boolean;
  /** Set (true or false) to make the item a checkbox (menuitemcheckbox), e.g. a column chooser. */
  checked?: boolean;
  /** Decorative icon before the label. */
  icon?: IconName;
}

let nextId = 0;
/** `min-w-44` of the menu list, in pixels. */
const MENU_MIN_WIDTH = 176;

/**
 * Dropdown menu (WAI-ARIA menu button): the trigger is a kit button, arrow keys and the first
 * letter move between items, Esc or a click outside closes it and returns focus to the trigger.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-menu',
  imports: [Button, Icon],
  host: {
    class: 'relative inline-block',
    '(document:click)': 'outside($event)',
  },
  template: `
    <button
      #trigger
      arkaaButton
      type="button"
      [variant]="variant()"
      [size]="size()"
      [iconOnly]="iconOnly()"
      [label]="label()"
      [class]="iconOnly() && chevron() ? 'w-auto! px-2!' : ''"
      [id]="id + '-trigger'"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="id"
      (click)="toggle()"
      (keydown)="triggerKey($event)"
    >
      <ng-content select="[arkaaMenuTrigger]" />
      @if (!iconOnly()) {
        {{ label() }}
      }
      @if (chevron()) {
        <arkaa-icon name="chevron-down" [size]="16" />
      }
    </button>
    @if (open()) {
      <ul
        #list
        role="menu"
        [id]="id"
        [attr.aria-labelledby]="id + '-trigger'"
        class="absolute z-20 mt-1 w-max max-w-80 min-w-44 list-none rounded-card border border-border bg-surface p-1 shadow-lg"
        [class]="motion"
        [class.right-0]="side() === 'end'"
        [class.left-0]="side() === 'start'"
        [class.invisible]="!placed()"
      >
        @for (item of items(); track item.id; let i = $index) {
          <li role="none">
            <button
              #menuItem
              type="button"
              [attr.role]="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
              [attr.aria-checked]="item.checked ?? null"
              tabindex="-1"
              [disabled]="item.disabled"
              [attr.aria-disabled]="item.disabled || null"
              class="flex min-h-9 w-full items-center rounded-md px-3 text-left text-body hover:bg-row-hover focus-visible:bg-row-hover focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              [class.text-error]="item.danger"
              [class.text-text]="!item.danger"
              (click)="choose(item)"
              (keydown)="itemKey($event, i)"
            >
              @if (item.checked !== undefined) {
                <span class="mr-2 inline-flex w-4" aria-hidden="true">
                  @if (item.checked) {
                    <arkaa-icon name="check" [size]="16" />
                  }
                </span>
              }
              @if (item.icon) {
                <span class="mr-2 inline-flex" aria-hidden="true">
                  <arkaa-icon [name]="item.icon" [size]="16" />
                </span>
              }
              {{ item.label }}
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class Menu {
  readonly items = input.required<MenuItem[]>();
  /** Visible text of the trigger, or its accessible name and tooltip when `iconOnly`. */
  readonly label = input.required<string>();
  readonly variant = input<ButtonVariant>('secondary');
  readonly size = input<'default' | 'compact'>('default');
  readonly iconOnly = input(false);
  readonly align = input<'start' | 'end'>('start');
  /** Shows a chevron after the label, e.g. on a switcher whose label is the current choice. */
  readonly chevron = input(false);
  readonly selected = output<string>();

  protected readonly id = `arkaa-menu-${nextId++}`;
  protected readonly motion = MENU_MOTION;
  protected readonly open = signal(false);
  /** Side the open menu is aligned to: `align`, unless that would put it off the screen. */
  protected readonly side = signal<'start' | 'end'>('start');
  /** False until the open menu has its final side, so it is never drawn on the wrong side. */
  protected readonly placed = signal(false);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('menuItem');
  private readonly list = viewChild<ElementRef<HTMLUListElement>>('list');

  protected toggle() {
    if (this.open()) this.close();
    else this.show('ArrowDown');
  }

  protected triggerKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    this.show(event.key);
  }

  protected itemKey(event: KeyboardEvent, index: number) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      this.close(event.key === 'Escape');
      return;
    }
    const target =
      menuIndex(event.key, index, this.items()) ?? typeahead(event.key, index, this.items());
    if (target === null) return;
    event.preventDefault();
    this.focus(target);
  }

  protected choose(item: MenuItem) {
    if (item.disabled) return;
    this.close(true);
    this.selected.emit(item.id);
  }

  protected outside(event: Event) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  private show(key: 'ArrowDown' | 'ArrowUp') {
    this.place(MENU_MIN_WIDTH);
    this.placed.set(false);
    this.open.set(true);
    const start = menuIndex(key === 'ArrowDown' ? 'Home' : 'End', 0, this.items());
    // Items render in the next change detection; place the menu by its rendered width (longer
    // labels make it wider than the minimum) while it is still invisible, show it on that side
    // and focus the first item after it.
    setTimeout(() => {
      const width = this.list()?.nativeElement.offsetWidth ?? 0;
      if (width > MENU_MIN_WIDTH) this.place(width);
      this.placed.set(true);
      this.changes.detectChanges();
      this.focus(start ?? 0);
    });
  }

  private place(width: number) {
    const trigger = this.host.nativeElement.getBoundingClientRect();
    this.side.set(menuAlign(this.align(), trigger, width, document.documentElement.clientWidth));
  }

  private focus(index: number) {
    this.buttons()[index]?.nativeElement.focus();
  }

  private close(returnFocus = false) {
    this.open.set(false);
    if (returnFocus) {
      this.host.nativeElement.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus();
    }
  }
}
