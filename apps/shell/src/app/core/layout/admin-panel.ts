import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button, Icon } from '@arkaa/ui';
import { Disclosure } from './disclosure';
import type { VisibleAdminGroup } from './navigation';

/** Next link index for arrow keys, Home and End (wraps at the ends); null for other keys. */
export function groupIndex(key: string, index: number, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (index + 1) % count;
    case 'ArrowUp':
    case 'ArrowLeft':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** The Administration groups as links with an icon, a title and what the group covers. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-admin-groups',
  imports: [Icon, RouterLink],
  template: `
    <ul
      class="m-0 grid list-none grid-cols-3 gap-x-5 gap-y-2 p-0 max-[1100px]:grid-cols-2 max-[640px]:grid-cols-1"
    >
      @for (group of groups(); track group.id; let i = $index) {
        <li>
          <a
            #groupLink
            class="flex gap-3 rounded-lg p-2.5 text-text no-underline hover:bg-row-hover focus-visible:bg-row-hover focus-visible:outline-2 focus-visible:outline-primary"
            [routerLink]="group.route"
            (click)="opened.emit()"
            (keydown)="move($event, i)"
          >
            <span
              class="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text"
            >
              <arkaa-icon [name]="group.icon" [size]="18" />
            </span>
            <span class="grid gap-0.5">
              <span class="font-semibold">{{ group.label }}</span>
              <span class="text-dense text-text-muted">{{ group.description }}</span>
            </span>
          </a>
        </li>
      }
    </ul>
  `,
})
export class AdminGroups {
  readonly groups = input.required<readonly VisibleAdminGroup[]>();
  /** A group link was followed (the panel closes). */
  readonly opened = output();
  private readonly links = viewChildren<ElementRef<HTMLAnchorElement>>('groupLink');

  /** Focuses the first group link (the panel opens with it focused). */
  focusFirst() {
    this.links()[0]?.nativeElement.focus();
  }

  protected move(event: KeyboardEvent, index: number) {
    const target = groupIndex(event.key, index, this.links().length);
    if (target === null) return;
    event.preventDefault();
    this.links()[target]?.nativeElement.focus();
  }
}

/**
 * Gear button and the Administration panel (DOC-007 02-administration-panel). Esc, the scrim or a
 * click outside closes it and returns focus to the gear.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-admin-panel',
  imports: [AdminGroups, Button, Icon],
  host: { '(document:click)': 'outside($event)', '(keydown.escape)': 'close(true)' },
  template: `
    <button
      #trigger
      arkaaButton
      variant="quiet"
      type="button"
      [iconOnly]="true"
      label="Administration"
      aria-controls="arkaa-admin-panel"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      <arkaa-icon name="settings" />
    </button>
    @if (open()) {
      <div
        aria-hidden="true"
        class="fixed inset-x-0 top-(--size-topbar) bottom-0 z-20 bg-scrim"
      ></div>
      <section
        #panel
        id="arkaa-admin-panel"
        aria-labelledby="arkaa-admin-panel-title"
        class="fixed top-[52px] right-[60px] z-30 max-h-[calc(100vh-70px)] w-[min(860px,calc(100vw-32px))] overflow-auto rounded-card border border-border bg-surface p-5 shadow-[0_12px_32px_rgb(42_35_32/0.16)] max-[640px]:right-2"
      >
        <h2 id="arkaa-admin-panel-title" class="m-0 mb-2 text-section font-semibold">
          Administration
        </h2>
        <arkaa-admin-groups [groups]="groups()" (opened)="close(false)" />
      </section>
    }
  `,
})
export class AdminPanel extends Disclosure {
  readonly groups = input.required<readonly VisibleAdminGroup[]>();
  protected readonly trigger = viewChild.required('trigger', { read: ElementRef });
  protected readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly list = viewChild(AdminGroups);

  protected override opened() {
    this.list()?.focusFirst();
  }
}
