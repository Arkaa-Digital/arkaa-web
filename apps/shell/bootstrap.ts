import { loadRemoteModule } from '@angular-architects/native-federation';
import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet, type Routes } from '@angular/router';
import {
  canViewRemote,
  GlobalIndicatorApi,
  InMemoryGlobalIndicatorApi,
  InMemoryOrganisationApi,
  InMemoryRoleApi,
  InMemorySettingsApi,
  InMemoryUserApi,
  InMemoryWorkflowApi,
  OrganisationApi,
  provideArkaaAuth,
  provideArkaaRemotes,
  type RemoteModule,
  RoleApi,
  runtimeConfig,
  SettingsApi,
  UserApi,
  WorkflowApi,
} from '@arkaa/core';
import { provideArkaaUi, ThemeToggle } from '@arkaa/ui';
import { autoLoginPartialRoutesGuard } from 'angular-auth-oidc-client';
import { Home, Layout, NotReady } from './layout';
import { DEPARTMENTS_ROUTE_PROVIDERS, departmentsPage } from './src/app/features/organisation';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-shell',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class Shell {}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-catalog-page',
  imports: [ThemeToggle, RouterOutlet],
  template: `<div class="mx-auto max-w-5xl p-6">
    <header class="mb-6 flex items-center gap-4 border-b border-border pb-4">
      <h1 class="text-page font-semibold">Arkaa</h1>
      <arkaa-theme-toggle class="ml-auto" />
    </header>
    <router-outlet />
  </div>`,
})
class CatalogPage {}

/** Loads a licensed module's routes from its Native Federation remote. */
const loadRemote = (remote: RemoteModule): Promise<Routes> =>
  loadRemoteModule<{ REMOTE_ROUTES: Routes }>({
    remoteEntry: remote.remoteEntry,
    exposedModule: remote.exposedModule,
  }).then((exposed) => exposed.REMOTE_ROUTES);

bootstrapApplication(Shell, {
  providers: [
    provideZonelessChangeDetection(),
    provideArkaaAuth(runtimeConfig()),
    provideArkaaRemotes({
      // Development address of the sample remote (pnpm start:template).
      templateBaseUrl: `${window.location.protocol}//${window.location.hostname}:4201/`,
      load: loadRemote,
    }),
    provideArkaaUi(),
    provideRouter([
      {
        // Canvas sign-in artboard (WEB-024); WEB-023 makes it the entry point of the local stack.
        path: 'sign-in',
        loadComponent: () => import('./sign-in').then((m) => m.SignIn),
      },
      {
        path: 'ui',
        component: CatalogPage,
        children: [
          {
            path: '',
            loadComponent: () => import('../../libs/ui/ui-catalog').then((ui) => ui.UiCatalog),
          },
        ],
      },
      {
        path: '',
        component: Layout,
        canActivate: [autoLoginPartialRoutesGuard],
        children: [
          { path: '', pathMatch: 'full', component: Home },
          {
            // MDM-S01/S02; WEB-006 swaps in the HTTP adapter from CORE-032.
            path: 'admin/masters',
            canMatch: [canViewRemote],
            data: { permission: 'MDM.MASTER.VIEW' },
            providers: [{ provide: GlobalIndicatorApi, useClass: InMemoryGlobalIndicatorApi }],
            loadComponent: () => import('./global-indicators').then((m) => m.GlobalIndicators),
          },
          {
            // TEN-S01/S02; WEB-005 swaps in the HTTP adapter from CORE-006.
            path: 'admin/organisation',
            canMatch: [canViewRemote],
            data: { permission: 'TEN.ORG.VIEW' },
            providers: [{ provide: OrganisationApi, useClass: InMemoryOrganisationApi }],
            loadComponent: () => import('./organisation').then((m) => m.Organisation),
          },
          {
            // TEN-S03; WEB-005 swaps in the HTTP adapter from CORE-006.
            path: 'admin/departments',
            canMatch: [canViewRemote],
            data: { permission: 'TEN.S03.VIEW' },
            providers: DEPARTMENTS_ROUTE_PROVIDERS,
            loadComponent: departmentsPage,
          },
          {
            // TEN-S04; WEB-005 swaps in the HTTP adapter from CORE-006.
            path: 'admin/wards',
            canMatch: [canViewRemote],
            data: { permission: 'TEN.S04.VIEW' },
            providers: [
              { provide: OrganisationStructureApi, useClass: InMemoryOrganisationStructureApi },
            ],
            loadComponent: () => import('./ward-setup').then((m) => m.WardSetup),
          },
          {
            // HUB-S01/S02; WEB-008 swaps in the HTTP adapter from CORE-016.
            path: 'admin/workflows',
            canMatch: [canViewRemote],
            data: { permission: 'HUB.WORKFLOW.VIEW' },
            providers: [{ provide: WorkflowApi, useClass: InMemoryWorkflowApi }],
            children: [
              {
                path: '',
                loadComponent: () =>
                  import('../../libs/admin/workflows').then((m) => m.WorkflowLibrary),
              },
              {
                path: ':id',
                loadComponent: () =>
                  import('../../libs/admin/workflows').then((m) => m.WorkflowEditor),
              },
            ],
          },
          {
            // IAM-S01; WEB-005 swaps in the HTTP adapter from CORE-007.
            path: 'admin/users',
            canMatch: [canViewRemote],
            data: { permission: 'IAM.USER.VIEW' },
            providers: [{ provide: UserApi, useClass: InMemoryUserApi }],
            loadComponent: () => import('./users').then((m) => m.Users),
          },
          {
            // IAM-S03; WEB-005 swaps in the HTTP adapter from CORE-007.
            path: 'admin/roles',
            canMatch: [canViewRemote],
            data: { permission: 'IAM.ROLE.VIEW' },
            providers: [{ provide: RoleApi, useClass: InMemoryRoleApi }],
            loadComponent: () => import('./roles').then((m) => m.Roles),
          },
          {
            // CFG-S01; WEB-006 swaps in the HTTP adapter from CORE-031.
            path: 'admin/settings',
            canMatch: [canViewRemote],
            data: { permission: 'CFG.SETTING.VIEW' },
            providers: [{ provide: SettingsApi, useClass: InMemorySettingsApi }],
            loadComponent: () =>
              import('../../libs/admin/settings').then((m) => m.ConfigurationCentre),
          },
          { path: '**', component: NotReady },
        ],
      },
    ]),
  ],
}).catch((error: unknown) => console.error(error));
