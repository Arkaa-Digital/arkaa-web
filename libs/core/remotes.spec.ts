import type { Route, Routes } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { ShellSession } from './shell-session';
import {
  canViewRemote,
  licensedRemotes,
  REMOTE_LOADER,
  RemoteManifestApi,
  RemoteRegistry,
  MockRemoteManifestApi,
  type RemoteModule,
  remoteMenu,
  withRemoteRoutes,
} from './remotes';

const lab: RemoteModule = {
  module: 'LAB',
  label: 'Laboratory',
  route: 'lab',
  permission: 'LAB.ORDER.VIEW',
  remoteEntry: 'http://127.0.0.1:4202/remoteEntry.json',
  exposedModule: './routes',
};
const tpl: RemoteModule = { ...lab, module: 'TPL', label: 'Template', route: 'template' };

describe('licensedRemotes', () => {
  it('keeps only remotes whose module the tenant has licensed', () => {
    expect(licensedRemotes([lab, tpl], ['TPL', 'TEN']).map((r) => r.module)).toEqual(['TPL']);
  });

  it('drops everything when nothing is licensed', () => {
    expect(licensedRemotes([lab, tpl], [])).toEqual([]);
  });
});

describe('MockRemoteManifestApi', () => {
  it('returns the sample remote only when its module is licensed', async () => {
    const api = new MockRemoteManifestApi('http://127.0.0.1:4201/');
    const licensed = await firstValueFrom(api.load(['TPL']));
    expect(licensed).toEqual([
      expect.objectContaining({
        module: 'TPL',
        route: 'template',
        remoteEntry: 'http://127.0.0.1:4201/remoteEntry.json',
        exposedModule: './routes',
      }),
    ]);
    expect(await firstValueFrom(api.load(['TEN', 'IAM']))).toEqual([]);
  });
});

describe('remoteMenu', () => {
  it('turns remotes into menu items guarded by permission and licence', () => {
    expect(remoteMenu([lab])).toEqual([
      { label: 'Laboratory', route: '/lab', permission: 'LAB.ORDER.VIEW', module: 'LAB' },
    ]);
  });
});

const layout = (): Routes => [
  { path: 'ui', children: [] },
  {
    path: '',
    children: [
      { path: '', pathMatch: 'full', children: [] },
      { path: '**', children: [] },
    ],
  },
];
const shellChildren = (routes: Routes) => routes[1].children ?? [];

describe('withRemoteRoutes', () => {
  it('adds one lazy route per remote before the catch-all and loads nothing yet', () => {
    const load = vi.fn(async () => [{ path: '' }] as Routes);
    const routes = withRemoteRoutes(layout(), [lab, tpl], load);
    expect(shellChildren(routes).map((route) => route.path)).toEqual(['', 'lab', 'template', '**']);
    expect(load).not.toHaveBeenCalled();
  });

  it('loads the remote routes from its entry when the route is first used', async () => {
    const load = vi.fn(async () => [{ path: '' }] as Routes);
    const route = shellChildren(withRemoteRoutes(layout(), [tpl], load))[1] as Route;
    await (route.loadChildren as () => Promise<Routes>)();
    expect(load).toHaveBeenCalledWith(tpl);
  });

  it('replaces remote routes added earlier instead of duplicating them', () => {
    const load = vi.fn(async () => [] as Routes);
    const once = withRemoteRoutes(layout(), [lab, tpl], load);
    const twice = withRemoteRoutes(once, [tpl], load);
    expect(shellChildren(twice).map((route) => route.path)).toEqual(['', 'template', '**']);
  });
});

describe('canViewRemote', () => {
  const guard = (permissions: string[], route: Route) =>
    runInInjectionContext(
      Injector.create({
        providers: [{ provide: ShellSession, useValue: { permissions: signal(permissions) } }],
      }),
      () => canViewRemote(route, []),
    );

  it('blocks a deep link to a remote whose VIEW permission the user lacks', () => {
    const [route] = shellChildren(withRemoteRoutes(layout(), [lab], vi.fn())).slice(1);
    expect(route.canMatch).toEqual([canViewRemote]);
    expect(guard([], route)).toBe(false);
    expect(guard(['LAB.ORDER.VIEW'], route)).toBe(true);
  });

  it('allows a remote that needs no permission', () => {
    const [route] = shellChildren(withRemoteRoutes(layout(), [tpl], vi.fn())).slice(1);
    expect(guard([], { ...route, data: { remote: 'TPL' } })).toBe(true);
  });
});

describe('RemoteRegistry', () => {
  it('retries the manifest after a failed load', async () => {
    const load = vi.fn();
    const router = { config: layout(), resetConfig: vi.fn() };
    const registry = runInInjectionContext(
      Injector.create({
        providers: [
          { provide: RemoteManifestApi, useValue: { load } },
          { provide: REMOTE_LOADER, useValue: vi.fn() },
          { provide: Router, useValue: router },
          { provide: RemoteRegistry },
        ],
      }),
      () => new RemoteRegistry(),
    );
    load.mockImplementationOnce(() => {
      throw new Error('offline');
    });
    load.mockReturnValue(of([tpl]));
    await expect(registry.load(['TPL'])).rejects.toThrow('offline');
    expect(await registry.load(['TPL'])).toBe(true);
    expect(registry.remotes().map((remote) => remote.module)).toEqual(['TPL']);
    expect(await registry.load(['TPL'])).toBe(false);
  });
});
