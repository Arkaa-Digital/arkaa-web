import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_BASE_URL,
  HttpSettingsApi,
  httpClientSend,
  InMemoryNumberSeriesApi,
  isLiveApi,
  SETTING_CATALOG,
  ShellSession,
  InMemoryRoleApi,
  InMemoryUserApi,
  NumberSeriesApi,
  InMemorySettingsApi,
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

/** IAM-S01; WEB-005 swaps in the HTTP adapter. */
export const USERS_ROUTE_PROVIDERS = [{ provide: UserApi, useClass: InMemoryUserApi }, UsersStore];

export const usersPage = () => import('./feature-users').then((m) => m.Users);

/** IAM-S03; WEB-005 swaps in the HTTP adapter from CORE-007. */
export const ROLES_ROUTE_PROVIDERS = [{ provide: RoleApi, useClass: InMemoryRoleApi }, RolesStore];

export const rolesPage = () => import('./feature-roles').then((m) => m.Roles);

/**
 * CFG-S01: the configuration service (CORE-031) when the runtime config lists "settings" in
 * liveApis, otherwise the in-memory adapter with synthetic data. Live writes apply to the signed
 * session facility; department overrides wait for the organisation department lookup.
 */
export function settingsApi(): SettingsApi {
  if (!isLiveApi('settings')) return new InMemorySettingsApi();
  const session = inject(ShellSession);
  return new HttpSettingsApi(
    httpClientSend(inject(HttpClient)),
    inject(API_BASE_URL),
    SETTING_CATALOG,
    () => {
      const facility = session.facilities.current();
      return {
        facilityId: facility?.id ?? '',
        facilityName: facility?.name ?? '',
        departments: [],
      };
    },
  );
}

export const SETTINGS_ROUTE_PROVIDERS = [{ provide: SettingsApi, useFactory: settingsApi }];

export const settingsPage = () => import('./feature-settings').then((m) => m.ConfigurationCentre);
