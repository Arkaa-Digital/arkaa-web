import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ShellSession } from '@arkaa/core';
import { PageHeader } from '@arkaa/ui';
import { AdminGroups } from './admin-panel';
import { ADMIN_GROUPS, visibleAdminGroups } from './navigation';

/** `/admin`: the Administration groups as a page (the breadcrumb's first link, and for phones). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-admin-overview',
  imports: [AdminGroups, PageHeader],
  template: `
    <arkaa-page-header
      title="Administration"
      description="Set up the hospital: organisation, people, settings, masters and workflows."
    />
    @if (groups().length) {
      <div class="rounded-card border border-border bg-surface p-4">
        <arkaa-admin-groups [groups]="groups()" />
      </div>
    } @else {
      <p class="rounded-card border border-border bg-surface p-10 text-center text-text-muted">
        Your role has no administration pages. Ask your administrator if you need access.
      </p>
    }
  `,
})
export class AdminOverview {
  private readonly session = inject(ShellSession);
  protected readonly groups = computed(() =>
    visibleAdminGroups(ADMIN_GROUPS, this.session.permissions(), this.session.licences()),
  );
}
