import { InMemoryNumberSeriesApi, NumberSeriesApi } from '@arkaa/core';
import { NumberSeriesStore } from './data-access';

/** Admin domain routes; the domain store lives and dies with the route (standard §4). */
export const NUMBER_SERIES_ROUTE_PROVIDERS = [
  { provide: NumberSeriesApi, useClass: InMemoryNumberSeriesApi },
  NumberSeriesStore,
];

export const numberSeriesPage = () =>
  import('./feature-number-series').then((m) => m.NumberSeriesScreen);
