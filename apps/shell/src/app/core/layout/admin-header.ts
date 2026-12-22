import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { VisibleAdminGroup } from './navigation';

/**
 * Above every administration page: the breadcrumb "Administration / <group>" and, for groups
 * with more than one page, links to its pages (DOC-007 03 to 11).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-admin-header',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Breadcrumb" class="mb-1 text-dense text-text-muted">
      <ol class="m-0 flex list-none flex-wrap gap-1 p-0">
        <li>
          <a class="text-accent-text no-underline hover:underline" routerLink="/admin"
            >Administration</a
          >
          <span aria-hidden="true"> /</span>
        </li>
        <li aria-current="page">{{ group().label }}</li>
      </ol>
    </nav>
    @if (group().pages.length > 1) {
      <nav
        [attr.aria-label]="group().label + ' pages'"
        class="mb-4 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
      >
        @for (link of group().pages; track link.route) {
          <a
            class="-mb-px border-b-2 border-transparent px-3.5 py-2.5 font-semibold whitespace-nowrap text-text-muted no-underline hover:text-text focus-visible:outline-2 focus-visible:outline-primary"
            [routerLink]="link.route"
            routerLinkActive="border-primary! text-accent-text!"
            ariaCurrentWhenActive="page"
            >{{ link.label }}</a
          >
        }
      </nav>
    }
  `,
})
export class AdminHeader {
  readonly group = input.required<VisibleAdminGroup>();
}
