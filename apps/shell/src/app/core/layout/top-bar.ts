import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ConnectionStatus, ShellSession } from '@arkaa/core';
import { Button, Icon, Menu, type MenuItem } from '@arkaa/ui';
import { AccountMenu } from './account-menu';
import { AdminPanel } from './admin-panel';
import type { VisibleAdminGroup } from './navigation';
import { Notifications } from './notifications';

/**
 * One-row top bar (DOC-007 01-app-shell): logo, facility, search, online status, bell, help,
 * gear (Administration) and the avatar menu. Tablet keeps the icons; phone adds the menu button
 * and folds search into an icon.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-top-bar',
  imports: [AccountMenu, AdminPanel, Button, Icon, Menu, Notifications],
  host: { class: 'sticky top-0 z-20 block' },
  template: `
    <header
      class="flex h-(--size-topbar) items-center gap-3 border-b border-border bg-surface px-4 max-[640px]:gap-1 max-[640px]:px-2"
    >
      @if (phone()) {
        <button
          arkaaButton
          variant="quiet"
          type="button"
          [iconOnly]="true"
          label="Open navigation"
          (click)="openNav.emit()"
        >
          <arkaa-icon name="menu" />
        </button>
      }
      <span class="flex items-center gap-2 text-[18px] font-bold whitespace-nowrap text-brand">
        <span aria-hidden="true" class="inline-block size-7 rounded-lg bg-accent"></span>Arkaa
      </span>
      @if (!phone()) {
        <arkaa-menu
          variant="secondary"
          size="compact"
          [chevron]="true"
          [items]="facilities()"
          [label]="facilityName()"
          [iconOnly]="tablet()"
          (selected)="facility.emit($event)"
        >
          <arkaa-icon arkaaMenuTrigger name="building" [size]="18" />
        </arkaa-menu>
        <div
          role="search"
          class="flex h-9 max-w-[520px] min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-surface-muted px-2.5 text-text-muted"
        >
          <arkaa-icon name="search" [size]="18" />
          <input
            #search
            type="search"
            aria-label="Search"
            placeholder="Search patients, bills, screens"
            class="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
          />
          <kbd
            class="rounded border border-border-strong bg-surface px-1.5 font-sans text-caption text-text-muted"
            >Ctrl K</kbd
          >
        </div>
      } @else {
        <button
          arkaaButton
          variant="quiet"
          type="button"
          [iconOnly]="true"
          label="Search"
          [attr.aria-expanded]="searching()"
          (click)="searching.set(!searching())"
        >
          <arkaa-icon name="search" />
        </button>
      }
      <span class="flex-1 max-[1100px]:flex-[0.15]"></span>
      @if (!phone()) {
        <span
          aria-live="polite"
          class="flex items-center gap-1.5 text-dense whitespace-nowrap"
          [class.text-success]="connection.online()"
          [class.text-warning]="!connection.online()"
          [attr.title]="connection.label()"
        >
          <span aria-hidden="true" class="size-2 rounded-full bg-current"></span>
          <span [class.sr-only]="tablet()">{{ connection.online() ? 'Online' : 'Offline' }}</span>
        </span>
      }
      <arkaa-notifications />
      @if (!phone()) {
        <button
          arkaaButton
          variant="quiet"
          type="button"
          [iconOnly]="true"
          label="Help"
          (click)="help.emit()"
        >
          <arkaa-icon name="help" />
        </button>
      }
      @if (adminGroups().length) {
        <arkaa-admin-panel [groups]="adminGroups()" />
      }
      <arkaa-account-menu
        [name]="session.displayName()"
        [detail]="accountDetail()"
        [densityLabel]="densityLabel()"
        (preferences)="preferences.emit()"
        (shortcuts)="help.emit()"
        (signOut)="session.signOut()"
      />
    </header>
    @if (phone() && searching()) {
      <div
        role="search"
        class="flex items-center gap-2 border-b border-border bg-surface px-4 py-2"
      >
        <arkaa-icon name="search" [size]="18" />
        <input
          #phoneSearch
          type="search"
          aria-label="Search"
          placeholder="Search patients, bills, screens"
          class="h-9 min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
        />
      </div>
    }
  `,
})
export class TopBar {
  readonly adminGroups = input.required<readonly VisibleAdminGroup[]>();
  readonly tablet = input(false);
  readonly phone = input(false);
  readonly openNav = output();
  readonly help = output();
  readonly preferences = output();
  readonly densityLabel = input('');
  /** The facility the user picked in the switcher. */
  readonly facility = output<string>();

  protected readonly session = inject(ShellSession);
  protected readonly connection = inject(ConnectionStatus);
  protected readonly searching = signal(false);
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly phoneSearch = viewChild<ElementRef<HTMLInputElement>>('phoneSearch');

  protected readonly facilityName = computed(
    () => this.session.facilities.current()?.name ?? 'Choose facility',
  );
  protected readonly facilities = computed<MenuItem[]>(() => {
    const current = this.session.facilities.current()?.id;
    return this.session.facilities
      .available()
      .map((option) => ({ id: option.id, label: option.name, checked: option.id === current }));
  });
  protected readonly accountDetail = computed(() =>
    [this.session.user()?.username, this.session.tenantName()].filter(Boolean).join(' · '),
  );

  /** Ctrl+K (BR-SHL-06): focus search; on a phone, open the search row first. */
  focusSearch() {
    if (!this.phone()) {
      this.search()?.nativeElement.focus();
      return;
    }
    this.searching.set(true);
    setTimeout(() => this.phoneSearch()?.nativeElement.focus());
  }
}
