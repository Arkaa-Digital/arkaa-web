import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface Crumb {
  label: string;
  /** Router link; the last crumb (the current page) has none. */
  link?: string;
}

/**
 * Page header: breadcrumb, title, optional description and actions. Project actions with
 * `<ng-container actions>`; primary action last so it sits at the right edge.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-page-header',
  imports: [RouterLink],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3 pb-4">
      <div class="grid min-w-0 gap-1">
        @if (crumbs().length) {
          <nav aria-label="Breadcrumb">
            <ol class="m-0 flex flex-wrap gap-1 p-0 text-caption text-text-muted">
              @for (crumb of crumbs(); track crumb.label; let last = $last) {
                <li class="flex list-none items-center gap-1">
                  @if (crumb.link && !last) {
                    <a class="hover:text-primary hover:underline" [routerLink]="crumb.link">{{
                      crumb.label
                    }}</a>
                    <span aria-hidden="true">/</span>
                  } @else {
                    <span [attr.aria-current]="last ? 'page' : null">{{ crumb.label }}</span>
                  }
                </li>
              }
            </ol>
          </nav>
        }
        <h1 class="m-0 truncate text-page font-semibold text-text" [class.sr-only]="titleHidden()">
          {{ title() }}
        </h1>
        @if (description()) {
          <p class="m-0 text-body text-text-muted">{{ description() }}</p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content select="[actions]" /></div>
    </header>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly crumbs = input<Crumb[]>([]);
  /** Keeps the heading for assistive technology only, where the page shows it elsewhere (a patient banner). */
  readonly titleHidden = input(false);
}
