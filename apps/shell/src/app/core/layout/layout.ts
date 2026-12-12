import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  HostListener,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  buildMenu,
  ConnectionStatus,
  IdleSession,
  LoadingIndicator,
  PatientBannerSlot,
  RemoteRegistry,
  remoteMenu,
  ShellSession,
  ShellShortcuts,
  ShortcutMap,
} from '@arkaa/core';
import { ThemeToggle } from '@arkaa/ui';
import { SHELL_MENU } from './menu';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-layout',
  host: {
    '(document:pointerdown)': 'idle.activity()',
    '(document:keydown)': 'idle.activity()',
    '(document:scroll)': 'idle.activity()',
  },
  imports: [NgComponentOutlet, RouterLink, RouterLinkActive, RouterOutlet, ThemeToggle],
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
            type="button"
            class="min-h-10 rounded border border-border px-3 text-left"
            (click)="choose(option.id)"
          >
            {{ option.name }}
          </button>
        }
      </main>
    } @else {
      <header
        class="flex min-h-[60px] flex-wrap items-center gap-4 border-b border-border bg-surface px-5 py-2"
      >
        <img src="brand/arkaa-logo.webp" alt="Arkaa Digital" class="h-10 w-auto" />
        <label class="flex items-center gap-2 text-dense text-text-muted">
          Facility
          <select
            class="h-9 rounded-lg border border-border-strong bg-surface px-3 text-dense text-text"
            (change)="choose($any($event.target).value)"
          >
            @for (option of session.facilities.available(); track option.id) {
              <option [value]="option.id" [selected]="option.id === facility()?.id">
                {{ option.name }}
              </option>
            }
          </select>
        </label>
        <div
          class="flex h-[38px] max-w-[560px] flex-[1_1_320px] items-center gap-2 rounded-lg border border-border-strong bg-surface-muted px-3"
        >
          <input
            #search
            type="search"
            aria-label="Search"
            placeholder="Search patient by name, UHID or mobile"
            class="min-w-0 flex-1 bg-transparent text-dense outline-none"
          />
          <kbd class="rounded border border-border-strong px-1.5 text-caption text-text-subtle"
            >Ctrl K</kbd
          >
        </div>
        <span
          aria-live="polite"
          class="ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption"
          [class]="
            connection.online()
              ? 'bg-status-done text-status-done-text'
              : 'bg-status-waiting text-status-waiting-text'
          "
        >
          <span aria-hidden="true" class="size-2 rounded-full bg-current"></span>
          {{ connection.label() }}
        </span>
        <span>{{ session.displayName() }}</span>
        @if (session.tenantName(); as tenant) {
          <span class="text-text-muted">{{ tenant }}</span>
        }
        <button type="button" class="min-h-10 px-3" (click)="help.showModal()">Shortcuts</button>
        <arkaa-theme-toggle />
        <button type="button" class="min-h-10 px-3" (click)="session.signOut()">Sign out</button>
        <span
          role="img"
          [attr.aria-label]="'Account: ' + (session.user()?.username ?? '')"
          class="flex size-9 items-center justify-center rounded-full bg-brand text-dense font-semibold text-primary-contrast"
          >{{ initials() }}</span
        >
      </header>
      @if (idle.warning()) {
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Signing out soon"
          class="flex items-center gap-4 border-b-2 border-warning bg-surface px-4 py-2"
        >
          <span>You will be signed out in one minute. Open forms are kept on this device.</span>
          <button
            type="button"
            class="min-h-10 rounded border border-border px-3"
            (click)="idle.activity()"
          >
            Stay signed in
          </button>
        </div>
      }
      @if (idle.restored()) {
        <div role="status" class="flex items-center gap-4 bg-surface px-4 py-2">
          <span>Unsaved work from your last session is restored when you reopen the form.</span>
          <button
            type="button"
            class="min-h-10 rounded border border-border px-3"
            (click)="idle.discard()"
          >
            Discard
          </button>
        </div>
      }
      @if (loading.busy()) {
        <div role="progressbar" aria-label="Loading" class="h-1 animate-pulse bg-primary"></div>
      }
      <div class="flex min-h-[calc(100vh-60px)]">
        <nav
          aria-label="Main"
          class="w-[220px] shrink-0 border-r border-border bg-surface px-3 py-4"
        >
          <ul class="grid gap-0.5">
            @for (item of menu(); track item.route) {
              <li>
                <a
                  class="flex h-[38px] items-center rounded-lg px-3 hover:bg-row-hover"
                  [routerLink]="item.route"
                  routerLinkActive="bg-accent-soft font-semibold text-accent-text"
                  [routerLinkActiveOptions]="{ exact: true }"
                  >{{ item.label }}</a
                >
              </li>
            }
          </ul>
        </nav>
        <main class="min-w-0 flex-1">
          <div data-slot="patient-banner" class="sticky top-0">
            <ng-container *ngComponentOutlet="banner.component(); inputs: banner.inputs()" />
          </div>
          <div class="p-6"><router-outlet /></div>
        </main>
      </div>
      <dialog
        #help
        aria-labelledby="shortcut-help-title"
        class="rounded border border-border bg-surface p-6"
      >
        <h2 id="shortcut-help-title" class="text-section font-semibold">Keyboard shortcuts</h2>
        <dl class="my-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          @for (shortcut of shortcutHelp; track shortcut.keys) {
            <dt>
              <kbd>{{ shortcut.keys }}</kbd>
            </dt>
            <dd>{{ shortcut.action }}</dd>
          }
        </dl>
        <form method="dialog"><button type="submit" class="min-h-10 px-3">Close</button></form>
      </dialog>
    }
  `,
})
export class Layout {
  protected readonly session = inject(ShellSession);
  protected readonly banner = inject(PatientBannerSlot);
  protected readonly loading = inject(LoadingIndicator);
  protected readonly idle = inject(IdleSession);
  protected readonly connection = inject(ConnectionStatus);
  /** Avatar initials from the signed-in username (for example tenant-admin -> TA). */
  protected readonly initials = computed(() =>
    (this.session.user()?.username ?? '')
      .split(/[^A-Za-z0-9]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join(''),
  );
  private readonly router = inject(Router);
  protected readonly error = signal('');
  protected readonly facility = this.session.facilities.current;
  private readonly remotes = inject(RemoteRegistry);
  protected readonly menu = computed(() =>
    buildMenu(
      [...SHELL_MENU, ...remoteMenu(this.remotes.remotes())],
      this.session.permissions(),
      this.session.licences(),
    ),
  );

  protected readonly shortcutHelp = ShortcutMap.help;
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');
  /** BR-SHL-06: Alt+n follows the visible menu, so hidden sections are skipped. */
  private readonly shortcuts = inject(ShellShortcuts).attach({
    focusSearch: () => this.search()?.nativeElement.focus(),
    openSection: (index) => {
      const item = this.menu()[index];
      if (item) void this.router.navigateByUrl(item.route);
    },
    closeDrawer: () => {
      const open = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
      open.item(open.length - 1)?.close();
    },
  });

  constructor() {
    void this.start();
    // BR-SHL-02: the idle countdown runs once a facility is chosen, and restarts per facility.
    effect(() => {
      if (this.facility()) this.idle.start();
      else this.idle.stop();
    });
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
