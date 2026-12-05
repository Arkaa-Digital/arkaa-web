import type { Route, Routes } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  licensedRemotes,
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

describe('withRemoteRoutes', () => {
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
