import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import {
  IdleSession,
  LoadingIndicator,
  PatientBannerSlot,
  RemoteRegistry,
  remoteMenu,
  ShellSession,
  ShellShortcuts,
  ShortcutMap,
  buildMenu,
} from '@arkaa/core';
import {
  applyDisplayPreferences,
  Button,
  defaultDisplayPreferences,
  devicePreferenceStore,
  DisplayPreferenceLoader,
  type DisplayPreferences,
  GRID_PREFERENCE_SCOPE,
  Icon,
  Menu,
  saveDisplayPreferences,
  type MenuItem,
  Toaster,
} from '@arkaa/ui';
import { filter, map } from 'rxjs';
import { AdminHeader } from './admin-header';
import { mediaQuery, PHONE, TABLET } from './media';
import { PreferencesDialog } from './preferences-dialog';
import {
  ADMIN_GROUPS,
  adminLocation,
  HOSPITAL_MENU,
  type NavItem,
  visibleAdminGroups,
  withNavIcon,
} from './navigation';
import { SideNav } from './side-nav';
import { TopBar } from './top-bar';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-layout',
  // WEB-035: grids on the screens below keep their choices per signed-in user on this device.
  providers: [
    {
      provide: GRID_PREFERENCE_SCOPE,
      useFactory: () => {
        const session = inject(ShellSession);
        return { store: devicePreferenceStore(), userId: () => session.user()?.userId ?? null };
      },
    },
  ],
  host: {
    '(document:pointerdown)': 'idle.activity()',
    '(document:keydown)': 'idle.activity()',
    '(document:scroll)': 'idle.activity()',
  },
  imports: [
    AdminHeader,
    Button,
    Icon,
    Menu,
    NgComponentOutlet,
    PreferencesDialog,
    RouterOutlet,
    SideNav,
    Toaster,
    TopBar,
  ],
  template: `
    @if (error()) {
      <p role="alert" class="m-6 text-error">{{ error() }}</p>
    } @else if (!session.ready()) {
      <p role="status" class="m-6">Signing in…</p>
    } @else if (!facility()) {
      <main class="mx-auto mt-12 grid max-w-md gap-4 p-6">
        <h1 class="text-page font-semibold">Choose a facility</h1>
        @for (option of session.facilities.available(); track option.id) {
          <button
            arkaaButton
            variant="secondary"
            type="button"
            class="justify-start!"
            (click)="choose(option.id)"
          >
            <arkaa-icon name="building" [size]="18" />{{ option.name }}
          </button>
        }
      </main>
    } @else {
      <arkaa-top-bar
        #topBar
        [adminGroups]="adminGroups()"
        [tablet]="tablet()"
        [phone]="phone()"
        (openNav)="openNav()"
        (help)="help.showModal()"
        [densityLabel]="densityLabel()"
        (preferences)="preferencesOpen.set(true)"
        (facility)="choose($event)"
      />
      @if (idle.warning()) {
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Signing out soon"
          class="flex flex-wrap items-center gap-4 border-b-2 border-warning bg-surface px-4 py-2"
        >
          <span>You will be signed out in one minute. Open forms are kept on this device.</span>
          <button
            arkaaButton
            variant="secondary"
            size="compact"
            type="button"
            (click)="idle.activity()"
          >
            Stay signed in
          </button>
        </div>
      }
      @if (idle.restored()) {
        <div role="status" class="flex flex-wrap items-center gap-4 bg-surface px-4 py-2">
          <span>Unsaved work from your last session is restored when you reopen the form.</span>
          <button
            arkaaButton
            variant="secondary"
            size="compact"
            type="button"
            (click)="idle.discard()"
          >
            Discard
          </button>
        </div>
      }
      @if (loading.busy()) {
        <div role="progressbar" aria-label="Loading" class="h-1 animate-pulse bg-primary"></div>
      }
      <div
        class="flex min-h-[calc(100vh-var(--size-topbar))]"
        [style.--arkaa-nav-width]="navWidth()"
      >
        @if (!phone()) {
          <aside
            class="shrink-0 border-r border-border bg-surface"
            [class.w-(--size-nav)]="!compactNav()"
            [class.w-(--size-nav-collapsed)]="compactNav()"
          >
            <arkaa-side-nav
              class="sticky top-(--size-topbar) h-[calc(100vh-var(--size-topbar))]!"
              [items]="menu()"
              [compact]="compactNav()"
              [collapsible]="!tablet()"
              (toggleCollapse)="collapsed.set(!collapsed())"
            />
          </aside>
        }
        <main class="min-w-0 flex-1 bg-surface-muted">
          <div data-slot="patient-banner" class="sticky top-(--size-topbar) z-10">
            <ng-container *ngComponentOutlet="banner.component(); inputs: banner.inputs()" />
          </div>
          <div class="px-6 pt-5 pb-24 max-[640px]:px-4 max-[640px]:pt-4">
            @if (adminPage(); as location) {
              <arkaa-admin-header [group]="location.group" />
            }
            <router-outlet />
          </div>
        </main>
      </div>
      @if (phone() && navOpen()) {
        <div aria-hidden="true" class="fixed inset-0 top-(--size-topbar) z-30 bg-scrim"></div>
        <section
          aria-label="Navigation"
          class="fixed top-0 bottom-0 left-0 z-40 flex w-[280px] max-w-[85vw] flex-col border-r border-border bg-surface shadow-[12px_0_32px_rgb(42_35_32/0.16)]"
        >
          <div class="flex items-center gap-2 border-b border-border p-2">
            <arkaa-menu
              class="min-w-0 flex-1"
              variant="secondary"
              size="compact"
              [chevron]="true"
              [items]="facilityItems()"
              [label]="facility()?.name ?? ''"
              (selected)="choose($event)"
            >
              <arkaa-icon arkaaMenuTrigger name="building" [size]="18" />
            </arkaa-menu>
            <button
              #closeNav
              arkaaButton
              variant="quiet"
              type="button"
              [iconOnly]="true"
              label="Close navigation"
              (click)="navOpen.set(false)"
            >
              <arkaa-icon name="close" />
            </button>
          </div>
          <arkaa-side-nav class="flex-1" [items]="menu()" (navigated)="navOpen.set(false)" />
        </section>
      }
      <arkaa-toaster />
      <arkaa-preferences-dialog
        [(open)]="preferencesOpen"
        [value]="display()"
        [defaults]="displayDefaults"
        (saved)="savePreferences($event)"
      />
      <dialog
        #help
        aria-labelledby="shortcut-help-title"
        class="m-auto w-[min(440px,calc(100vw-32px))] rounded-card border border-border bg-surface p-6 text-text"
      >
        <h2 id="shortcut-help-title" class="m-0 text-section font-semibold">Keyboard shortcuts</h2>
        <dl class="my-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          @for (shortcut of shortcutHelp; track shortcut.keys) {
            <dt>
              <kbd
                class="rounded border border-border-strong bg-surface-muted px-1.5 font-sans text-caption"
                >{{ shortcut.keys }}</kbd
              >
            </dt>
            <dd class="m-0">{{ shortcut.action }}</dd>
          }
        </dl>
        <form method="dialog" class="flex justify-end">
          <button arkaaButton variant="secondary" type="submit">Close</button>
        </form>
      </dialog>
    }
  `,
})
export class Layout {
  protected readonly session = inject(ShellSession);
  protected readonly banner = inject(PatientBannerSlot);
  protected readonly loading = inject(LoadingIndicator);
  protected readonly idle = inject(IdleSession);
  private readonly router = inject(Router);
  private readonly preferences = devicePreferenceStore();
  private readonly touch = window.matchMedia('(pointer: coarse)').matches;
  /** WEB-032 AC 2: the signed-in user's display choice on this device. */
  protected readonly displayDefaults = defaultDisplayPreferences(this.touch);
  protected readonly display = signal<DisplayPreferences>(this.displayDefaults);
  protected readonly preferencesOpen = signal(false);
  protected readonly densityLabel = computed(() =>
    this.display().density === 'comfortable' ? 'Comfortable' : 'Compact',
  );
  protected readonly error = signal('');
  protected readonly facility = this.session.facilities.current;
  private readonly remotes = inject(RemoteRegistry);

  protected readonly tablet = mediaQuery(TABLET);
  protected readonly phone = mediaQuery(PHONE);
  /** Desktop Collapse button; tablet width always shows the icon rail. */
  protected readonly collapsed = signal(false);
  protected readonly compactNav = computed(() => this.tablet() || this.collapsed());
  protected readonly navOpen = signal(false);
  /** Width of the left navigation, for bars fixed to the bottom of the content (save bars). */
  protected readonly navWidth = computed(() =>
    this.phone() ? '0px' : this.compactNav() ? 'var(--size-nav-collapsed)' : 'var(--size-nav)',
  );

  /** BR-SHL-01: hospital work the user may view and the tenant has licensed. */
  protected readonly menu = computed<NavItem[]>(() => {
    const items: NavItem[] = [
      ...HOSPITAL_MENU,
      ...remoteMenu(this.remotes.remotes()).map(withNavIcon),
    ];
    const visible = new Set(
      buildMenu(items, this.session.permissions(), this.session.licences()).map((i) => i.route),
    );
    return items.filter((item) => visible.has(item.route));
  });
  protected readonly adminGroups = computed(() =>
    visibleAdminGroups(ADMIN_GROUPS, this.session.permissions(), this.session.licences()),
  );
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly adminPage = computed(() => adminLocation(this.adminGroups(), this.url()));
  protected readonly facilityItems = computed<MenuItem[]>(() => {
    const current = this.facility()?.id;
    return this.session.facilities
      .available()
      .map((option) => ({ id: option.id, label: option.name, checked: option.id === current }));
  });

  protected readonly shortcutHelp = ShortcutMap.help;
  private preferenceLoader?: DisplayPreferenceLoader;
  private readonly topBar = viewChild(TopBar);
  private readonly closeNav = viewChild('closeNav', { read: ElementRef });
  /** BR-SHL-06: Alt+n follows the visible menu, so hidden sections are skipped. */
  private readonly shortcuts = inject(ShellShortcuts).attach({
    focusSearch: () => this.topBar()?.focusSearch(),
    openSection: (index) => {
      const item = this.menu()[index];
      if (item) void this.router.navigateByUrl(item.route);
    },
    closeDrawer: () => {
      if (this.navOpen()) {
        this.navOpen.set(false);
        return;
      }
      const open = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
      const top = open.item(open.length - 1);
      // The dialog's own cancel handling decides first, so a drawer with unsaved input asks
      // "Discard changes?" instead of closing (WEB-034).
      if (top?.dispatchEvent(new Event('cancel', { cancelable: true }))) top.close();
    },
  });

  constructor() {
    void this.start();
    // WEB-032: device defaults at once (compact on pointer devices), then the user's own choice.
    applyDisplayPreferences(document.documentElement, this.displayDefaults);
    const loader = new DisplayPreferenceLoader(this.preferences, this.touch);
    this.preferenceLoader = loader;
    effect(() => {
      const userId = this.session.user()?.userId;
      if (!userId) return;
      // A late read for an earlier user, or one overtaken by a save, is dropped by the loader.
      void loader.load(userId).then((prefs) => {
        if (!prefs || this.session.user()?.userId !== userId) return;
        this.display.set(prefs);
        applyDisplayPreferences(document.documentElement, prefs);
      });
    });
    // BR-SHL-02: the idle countdown runs once a facility is chosen, and restarts per facility.
    effect(() => {
      if (this.facility()) this.idle.start();
      else this.idle.stop();
    });
  }

  /** Applies the choice at once and keeps it on this device for this user only (WEB-032 AC 2). */
  protected savePreferences(prefs: DisplayPreferences) {
    this.preferenceLoader?.invalidate();
    this.display.set(prefs);
    applyDisplayPreferences(document.documentElement, prefs);
    const userId = this.session.user()?.userId;
    if (userId) void saveDisplayPreferences(this.preferences, userId, prefs).catch(() => undefined);
  }

  /** The phone navigation opens with focus on its close button. */
  protected openNav() {
    this.navOpen.set(true);
    setTimeout(() => (this.closeNav()?.nativeElement as HTMLElement | undefined)?.focus());
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent) {
    if (!this.facility()) return;
    this.shortcuts.handle(event);
  }

  private async start() {
    try {
      await this.session.start();
    } catch {
      this.error.set('Your account is not linked to a hospital. Contact your administrator.');
      return;
    }
    await this.loadRemotes().catch((error: unknown) => console.error('Module remotes', error));
  }

  /** WEB-003: register licensed module remotes, then re-run a deep link that arrived first. */
  private async loadRemotes() {
    const changed = await this.remotes.load(this.session.licences());
    if (changed && this.router.url !== '/') {
      await this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' });
    }
  }

  /** BR-SHL-03: switching facility closes patient context and returns home. */
  protected choose(facilityId: string) {
    const switching = this.facility() !== null;
    this.navOpen.set(false);
    // A refused selection leaves no permissions (fail closed); the menu shows Home only.
    this.session.selectFacility(facilityId).catch(() => undefined);
    if (switching) {
      this.banner.clear();
      void this.router.navigateByUrl('/');
    }
  }
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-home',
  template: `<h1 class="text-page font-semibold">Welcome, {{ session.displayName() }}</h1>
    <p>{{ session.facilities.current()?.name }}</p>`,
})
export class Home {
  protected readonly session = inject(ShellSession);
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-not-ready',
  template: `<h1 class="text-page font-semibold">Not available yet</h1>
    <p>This screen arrives with its module.</p>`,
})
export class NotReady {}
