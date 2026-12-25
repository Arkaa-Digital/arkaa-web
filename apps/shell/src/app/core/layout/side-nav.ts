import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Button, Icon } from '@arkaa/ui';
import type { NavItem } from './navigation';

/**
 * Left navigation (DOC-007 01-app-shell): hospital-work modules the user may open. `compact`
 * shows icons only (tablet width or collapsed); each link keeps its name for screen readers.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-side-nav',
  imports: [Button, Icon, RouterLink, RouterLinkActive],
  host: { class: 'flex h-full flex-col' },
  template: `
    <nav aria-label="Main" class="flex flex-1 flex-col px-2 py-3">
      <ul class="m-0 grid list-none gap-0.5 p-0">
        @for (item of items(); track item.route) {
          <li>
            <a
              class="flex h-(--size-nav-item) items-center gap-2.5 rounded-lg px-3 text-text no-underline hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-primary"
              [class.justify-center]="compact()"
              [attr.title]="compact() ? item.label : null"
              [routerLink]="item.route"
              routerLinkActive="bg-accent-soft font-semibold text-accent-text shadow-[inset_3px_0_0_var(--color-primary)]"
              [routerLinkActiveOptions]="{ exact: item.route === '/' }"
              ariaCurrentWhenActive="page"
              (click)="navigated.emit()"
            >
              <arkaa-icon [name]="item.icon" [size]="18" />
              <span [class.sr-only]="compact()">{{ item.label }}</span>
            </a>
          </li>
        }
      </ul>
      @if (collapsible()) {
        <button
          arkaaButton
          variant="quiet"
          type="button"
          [class]="compact() ? 'mt-auto text-text-muted' : 'mt-auto justify-start! text-text-muted'"
          [iconOnly]="compact()"
          [label]="compact() ? 'Expand navigation' : 'Collapse navigation'"
          (click)="toggleCollapse.emit()"
        >
          <arkaa-icon name="menu" [size]="18" />
          @if (!compact()) {
            Collapse
          }
        </button>
      }
    </nav>
  `,
})
export class SideNav {
  readonly items = input.required<readonly NavItem[]>();
  readonly compact = input(false);
  /** Desktop only: the Collapse button at the foot of the menu. */
  readonly collapsible = input(false);
  readonly toggleCollapse = output();
  /** A link was followed (the phone menu closes). */
  readonly navigated = output();
}
