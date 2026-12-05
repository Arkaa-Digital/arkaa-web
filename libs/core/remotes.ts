import {
  type EnvironmentProviders,
  inject,
  Injectable,
  InjectionToken,
  makeEnvironmentProviders,
  signal,
} from '@angular/core';
import { type CanMatchFn, Router, type Routes } from '@angular/router';
import { firstValueFrom, type Observable, of } from 'rxjs';
import type { MenuItem } from './menu';
import { ShellSession } from './shell-session';

/** One module UI remote in the licence manifest (ENT). */
export interface RemoteModule {
  /** Licensed module code, e.g. LAB. */
  module: string;
  label: string;
  /** Route under the shell layout, without a leading slash. */
  route: string;
  /** IAM VIEW permission needed to see the menu entry. */
  permission?: string;
  /** Native Federation remote entry URL. */
  remoteEntry: string;
  /** Exposed module that exports REMOTE_ROUTES. */
  exposedModule: string;
}

/** Loads a remote's exposed routes (Native Federation in the shell, a fake in tests). */
export type RemoteLoader = (remote: RemoteModule) => Promise<Routes>;

/** Port for the licence service's UI manifest; the HTTP adapter comes with the ENT API. */
export abstract class RemoteManifestApi {
  abstract load(licences: readonly string[]): Observable<RemoteModule[]>;
}

/** Synthetic manifest until the licence service publishes the UI manifest endpoint. */
export class MockRemoteManifestApi extends RemoteManifestApi {
  constructor(private readonly templateBaseUrl: string) {
    super();
  }

  load(licences: readonly string[]): Observable<RemoteModule[]> {
    const catalog: RemoteModule[] = [
      {
        module: 'TPL',
        label: 'Module template',
        route: 'template',
        remoteEntry: new URL('remoteEntry.json', this.templateBaseUrl).toString(),
        exposedModule: './routes',
      },
    ];
    return of(licensedRemotes(catalog, licences));
  }
}

/** A remote is loaded only if its module is licensed, even if the manifest lists it. */
export function licensedRemotes(
  remotes: readonly RemoteModule[],
  licences: readonly string[],
): RemoteModule[] {
  const licensed = new Set(licences);
  return remotes.filter((remote) => licensed.has(remote.module));
}

export function remoteMenu(remotes: readonly RemoteModule[]): MenuItem[] {
  return remotes.map((remote) => ({
    label: remote.label,
    route: `/${remote.route}`,
    ...(remote.permission ? { permission: remote.permission } : {}),
    module: remote.module,
  }));
}

/**
 * Returns a copy of the router config with one lazy route per remote inside the shell layout
 * (the '' route whose children end with '**'). Remote routes added earlier are replaced.
 */
export function withRemoteRoutes(
  config: Routes,
  remotes: readonly RemoteModule[],
  load: RemoteLoader,
): Routes {
  return config.map((route) => {
    const children = route.children ?? [];
    if (route.path !== '' || !children.some((child) => child.path === '**')) return route;
    const own = children.filter((child) => !child.data?.['remote']);
    const catchAll = own.findIndex((child) => child.path === '**');
    const added: Routes = remotes.map((remote) => ({
      path: remote.route,
      data: { remote: remote.module, permission: remote.permission },
      canMatch: [canViewRemote],
      loadChildren: () => load(remote),
    }));
    return { ...route, children: [...own.slice(0, catchAll), ...added, ...own.slice(catchAll)] };
  });
}

/**
 * BR-SHL-01 for deep links: a remote route matches only if the user holds its VIEW permission,
 * otherwise the shell's "Not available yet" page shows. The server still checks every call.
 */
export const canViewRemote: CanMatchFn = (route) => {
  const permission = route.data?.['permission'] as string | undefined;
  return !permission || inject(ShellSession).permissions().includes(permission);
};

export const REMOTE_LOADER = new InjectionToken<RemoteLoader>('Arkaa remote loader');

/** Licensed module remotes for the signed-in tenant; registers their routes on load. */
@Injectable({ providedIn: 'root' })
export class RemoteRegistry {
  private readonly api = inject(RemoteManifestApi);
  private readonly loader = inject(REMOTE_LOADER);
  private readonly router = inject(Router);
  readonly remotes = signal<RemoteModule[]>([]);
  private loaded: readonly string[] | null = null;

  /** Registers the remotes once per licence set; returns whether the routes changed. */
  async load(licences: readonly string[]): Promise<boolean> {
    if (this.loaded?.join() === licences.join()) return false;
    const remotes = licensedRemotes(await firstValueFrom(this.api.load(licences)), licences);
    this.router.resetConfig(withRemoteRoutes(this.router.config, remotes, this.loader));
    this.remotes.set(remotes);
    // Only after success, so a failed manifest call is retried on the next load.
    this.loaded = [...licences];
    return true;
  }
}

/** Module remotes from the licence manifest (mock until the ENT UI manifest API exists). */
export function provideArkaaRemotes(config: {
  templateBaseUrl: string;
  load: RemoteLoader;
}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: RemoteManifestApi, useValue: new MockRemoteManifestApi(config.templateBaseUrl) },
    { provide: REMOTE_LOADER, useValue: config.load },
  ]);
}
