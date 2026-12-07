import { GlobalIndicatorApi, InMemoryGlobalIndicatorApi } from '@arkaa/core';
import { GlobalIndicatorsStore } from './data-access';

/** MDM-S01/S02; WEB-006 swaps in the HTTP adapter from CORE-032. The store lives with the route. */
export const GLOBAL_INDICATORS_ROUTE_PROVIDERS = [
  { provide: GlobalIndicatorApi, useClass: InMemoryGlobalIndicatorApi },
  GlobalIndicatorsStore,
];

export const globalIndicatorsPage = () =>
  import('./feature-global-indicators').then((m) => m.GlobalIndicators);
