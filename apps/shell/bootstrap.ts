import { loadRemoteModule } from '@angular-architects/native-federation';
import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet, type Routes } from '@angular/router';
import {
  canViewRemote,
  provideArkaaAuth,
  provideArkaaRemotes,
  type RemoteModule,
  runtimeConfig,
} from '@arkaa/core';
import { kitRoutes, ThemeToggle, unsavedChangesGuard } from '@arkaa/ui';
import { autoLoginPartialRoutesGuard } from 'angular-auth-oidc-client';
import { AdminOverview, Home, Layout, NotReady } from './src/app/core/layout';
import {
  PATIENTS_ROUTE_PROVIDERS,
  patientDetailsPage,
  patientSelectorGalleryPage,
  patientsPage,
} from './src/app/features/patients';
import {
  NUMBER_SERIES_ROUTE_PROVIDERS,
  numberSeriesPage,
  ROLES_ROUTE_PROVIDERS,
  rolesPage,
  SETTINGS_ROUTE_PROVIDERS,
  settingsPage,
  SECURITY_ROUTE_PROVIDERS,
  securityPage,
  USERS_ROUTE_PROVIDERS,
  usersPage,
} from './src/app/features/admin';
import {
  GLOBAL_INDICATORS_ROUTE_PROVIDERS,
  globalIndicatorsPage,
} from './src/app/features/masters';
import {
  DEPARTMENTS_ROUTE_PROVIDERS,
  departmentsPage,
  ORGANISATION_ROUTE_PROVIDERS,
  organisationPage,
  WARDS_ROUTE_PROVIDERS,
  wardsPage,
} from './src/app/features/organisation';
import {
  MY_TASKS_ROUTE_PROVIDERS,
  myTasksPage,
  RUN_MONITOR_ROUTE_PROVIDERS,
  runDetailPage,
  runMonitorPage,
  WORKFLOW_LIBRARY_ROUTE_PROVIDERS,
  workflowEditorPage,
  pipelineEditorPage,
  workflowLibraryPage,
} from './src/app/features/workflow';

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

/**
 * WEB-032: `true` in the development and demo builds, `false` in production; set by the `define`
 * option of each shell build configuration in angular.json.
 */
declare const ARKAA_KIT: boolean;

bootstrapApplication(Shell, {
  providers: [
    provideZonelessChangeDetection(),
    provideArkaaAuth(runtimeConfig()),
    provideArkaaRemotes({
      // Development address of the sample remote (pnpm start:template).
      templateBaseUrl: `${window.location.protocol}//${window.location.hostname}:4201/`,
      load: loadRemote,
    }),
    provideRouter([
      {
        // Canvas sign-in artboard (WEB-024); WEB-023 makes it the entry point of the local stack.
        path: 'sign-in',
        loadComponent: () => import('./src/app/core/auth').then((m) => m.SignIn),
      },
      // WEB-032: development and demo builds only. ARKAA_KIT is a build constant, so a
      // production build drops this branch and the gallery chunk with it (tools/check-kit-build.mjs).
      ...(ARKAA_KIT ? kitRoutes(true).map((route) => ({ ...route, component: CatalogPage })) : []),
      {
        path: 'ui',
        component: CatalogPage,
        children: [
          {
            path: '',
            loadComponent: () => import('../../libs/ui/ui-catalog').then((ui) => ui.UiCatalog),
          },
          {
            path: 'patient-selector',
            loadComponent: patientSelectorGalleryPage,
          },
        ],
      },
      {
        path: '',
        component: Layout,
        canActivate: [autoLoginPartialRoutesGuard],
        children: [
          { path: '', pathMatch: 'full', component: Home },
          // DOC-007: the Administration groups as a page (breadcrumb target, phones).
          { path: 'admin', pathMatch: 'full', component: AdminOverview },
          {
            // MDM-S01/S02; WEB-006 swaps in the HTTP adapter from CORE-032.
            path: 'admin/masters',
            canMatch: [canViewRemote],
            data: { permission: 'MDM.MASTER.VIEW' },
            providers: GLOBAL_INDICATORS_ROUTE_PROVIDERS,
            loadComponent: globalIndicatorsPage,
          },
          {
            // TEN-S01/S02; WEB-005 swaps in the HTTP adapter from CORE-006.
            path: 'admin/organisation',
            canMatch: [canViewRemote],
            data: { permission: 'TEN.ORG.VIEW' },
            providers: ORGANISATION_ROUTE_PROVIDERS,
            canDeactivate: [unsavedChangesGuard],
            loadComponent: organisationPage,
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
            providers: WARDS_ROUTE_PROVIDERS,
            loadComponent: wardsPage,
          },
          {
            // HUB-S01/S02; pipelines on CORE-016 when "pipelines" is in liveApis (WEB-008).
            path: 'admin/workflows',
            canMatch: [canViewRemote],
            data: { permission: 'HUB.WORKFLOW.VIEW' },
            providers: WORKFLOW_LIBRARY_ROUTE_PROVIDERS,
            children: [
              { path: '', loadComponent: workflowLibraryPage },
              { path: 'pipelines', loadComponent: pipelineEditorPage },
              { path: ':id', loadComponent: workflowEditorPage },
            ],
          },
          {
            // HUB-S03; WEB-008 swaps in the HTTP adapter from CORE-017.
            path: 'admin/workflow-runs',
            canMatch: [canViewRemote],
            data: { permission: 'HUB.S03.VIEW' },
            providers: RUN_MONITOR_ROUTE_PROVIDERS,
            children: [
              { path: '', loadComponent: runMonitorPage },
              { path: ':id', loadComponent: runDetailPage },
            ],
          },
          {
            // PAT-S01; WEB-007 swaps in the HTTP adapter from CORE-019.
            path: 'patients',
            canMatch: [canViewRemote],
            data: { permission: 'PAT.PATIENT.READ' },
            providers: PATIENTS_ROUTE_PROVIDERS,
            children: [
              { path: '', loadComponent: patientsPage },
              { path: ':id', loadComponent: patientDetailsPage },
            ],
          },
          {
            // HUB-S04; WEB-008 swaps in the HTTP adapter from CORE-028.
            path: 'my-tasks',
            canMatch: [canViewRemote],
            data: { permission: 'HUB.S04.VIEW' },
            providers: MY_TASKS_ROUTE_PROVIDERS,
            loadComponent: myTasksPage,
          },
          {
            // IAM-S01; WEB-005 swaps in the HTTP adapter from CORE-007.
            path: 'admin/users',
            canMatch: [canViewRemote],
            data: { permission: 'IAM.USER.VIEW' },
            providers: USERS_ROUTE_PROVIDERS,
            loadComponent: usersPage,
          },
          {
            // IAM-S03; WEB-005 swaps in the HTTP adapter from CORE-007.
            path: 'admin/roles',
            canMatch: [canViewRemote],
            data: { permission: 'IAM.ROLE.VIEW' },
            providers: ROLES_ROUTE_PROVIDERS,
            loadComponent: rolesPage,
          },
          {
            // NUM-S01; WEB-006 swaps in the HTTP adapter from CORE-011.
            path: 'admin/number-series',
            canMatch: [canViewRemote],
            data: { permission: 'CFG.NUM.VIEW' },
            providers: NUMBER_SERIES_ROUTE_PROVIDERS,
            loadComponent: numberSeriesPage,
          },
          {
            // CFG-S01; WEB-006 swaps in the HTTP adapter from CORE-031.
            path: 'admin/settings',
            canMatch: [canViewRemote],
            data: { permission: 'CFG.SETTINGS.VIEW' },
            providers: SETTINGS_ROUTE_PROVIDERS,
            canDeactivate: [unsavedChangesGuard],
            loadComponent: settingsPage,
          },
          {
            // SEC-S01 (WEB-025); in-memory until CORE-035 merges.
            path: 'admin/security',
            canMatch: [canViewRemote],
            data: { permission: 'ADMIN.IDENTITY.READ' },
            providers: SECURITY_ROUTE_PROVIDERS,
            canDeactivate: [unsavedChangesGuard],
            loadComponent: securityPage,
          },
          { path: '**', component: NotReady },
        ],
      },
    ]),
  ],
}).catch((error: unknown) => console.error(error));
