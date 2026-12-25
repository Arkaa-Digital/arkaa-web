import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_BASE_URL,
  HttpIdentityProvidersApi,
  HttpIdentitySettingsApi,
  IdentityProvidersApi,
  InMemoryIdentityProvidersApi,
  HttpSettingsApi,
  HttpUserApi,
  httpClientSend,
  InMemoryNumberSeriesApi,
  isLiveApi,
  SETTING_CATALOG,
  settingsSessionScope,
  ShellSession,
  InMemoryRoleApi,
  InMemoryUserApi,
  NumberSeriesApi,
  InMemorySettingsApi,
  IdentitySettingsApi,
  InMemoryIdentitySettingsApi,
  RoleApi,
  SettingsApi,
  UserApi,
} from '@arkaa/core';
import { NumberSeriesStore, RolesStore, UsersStore } from './data-access';

/** Admin domain routes; the domain store lives and dies with the route (standard §4). */
export const NUMBER_SERIES_ROUTE_PROVIDERS = [
  { provide: NumberSeriesApi, useClass: InMemoryNumberSeriesApi },
  NumberSeriesStore,
];

export const numberSeriesPage = () =>
  import('./feature-number-series').then((m) => m.NumberSeriesScreen);

/**
 * IAM-S01 (WEB-031): the user directory of the auth service (CORE-042) when the runtime config lists
 * "identity" in liveApis, otherwise the in-memory adapter with synthetic data.
 */
export function userApi(): UserApi {
  if (!isLiveApi('identity')) return new InMemoryUserApi();
  return new HttpUserApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

export const USERS_ROUTE_PROVIDERS = [{ provide: UserApi, useFactory: userApi }, UsersStore];

export const usersPage = () => import('./feature-users').then((m) => m.Users);

/** IAM-S03; WEB-005 swaps in the HTTP adapter from CORE-007. */
export const ROLES_ROUTE_PROVIDERS = [{ provide: RoleApi, useClass: InMemoryRoleApi }, RolesStore];

export const rolesPage = () => import('./feature-roles').then((m) => m.Roles);

/**
 * CFG-S01: the configuration service (CORE-031) when the runtime config lists "settings" in
 * liveApis, otherwise the in-memory adapter with synthetic data. Live writes apply to the signed
 * bearer session's facility and department claims; another selected facility is refused.
 */
export function settingsApi(): SettingsApi {
  if (!isLiveApi('settings')) return new InMemorySettingsApi();
  const session = inject(ShellSession);
  return new HttpSettingsApi(
    httpClientSend(inject(HttpClient)),
    inject(API_BASE_URL),
    SETTING_CATALOG,
    () => settingsSessionScope(session.facilities.current(), session.user()),
  );
}

export const SETTINGS_ROUTE_PROVIDERS = [{ provide: SettingsApi, useFactory: settingsApi }];

export const settingsPage = () => import('./feature-settings').then((m) => m.ConfigurationCentre);

/**
 * SEC-S01 (WEB-025, WEB-031): the identity settings and providers of the auth service (CORE-035)
 * when the runtime config lists "identity" in liveApis, otherwise in-memory adapters with
 * synthetic data that share one sign-in rule.
 */
export function identitySettingsApi(): IdentitySettingsApi {
  if (!isLiveApi('identity')) return new InMemoryIdentitySettingsApi();
  return new HttpIdentitySettingsApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

export function identityProvidersApi(): IdentityProvidersApi {
  if (!isLiveApi('identity')) {
    const settings = inject(IdentitySettingsApi) as InMemoryIdentitySettingsApi;
    const providers = new InMemoryIdentityProvidersApi();
    providers.switches = settings.switches;
    settings.enabledProviders = () => providers.enabledCount();
    return providers;
  }
  return new HttpIdentityProvidersApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

export const SECURITY_ROUTE_PROVIDERS = [
  { provide: IdentitySettingsApi, useFactory: identitySettingsApi },
  { provide: IdentityProvidersApi, useFactory: identityProvidersApi },
];

export const securityPage = () => import('./feature-security').then((m) => m.SecuritySettings);
