import { InMemoryNumberSeriesApi, InMemoryUserApi, NumberSeriesApi, UserApi } from '@arkaa/core';
import { NumberSeriesStore, UsersStore } from './data-access';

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
