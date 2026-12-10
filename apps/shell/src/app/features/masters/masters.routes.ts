import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_BASE_URL,
  GlobalIndicatorApi,
  HttpGlobalIndicatorApi,
  httpClientSend,
  InMemoryGlobalIndicatorApi,
  isLiveApi,
} from '@arkaa/core';
import { GlobalIndicatorsStore } from './data-access';

/**
 * MDM-S01/S02: the configuration service (CORE-032) when the runtime config lists
 * "global-indicators" in liveApis (WEB-006), otherwise the in-memory adapter with synthetic data.
 */
export function globalIndicatorApi(): GlobalIndicatorApi {
  if (!isLiveApi('global-indicators')) return new InMemoryGlobalIndicatorApi();
  return new HttpGlobalIndicatorApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

/** The store lives with the route (frontend standard §4). */
export const GLOBAL_INDICATORS_ROUTE_PROVIDERS = [
  { provide: GlobalIndicatorApi, useFactory: globalIndicatorApi },
  GlobalIndicatorsStore,
];

export const globalIndicatorsPage = () =>
  import('./feature-global-indicators').then((m) => m.GlobalIndicators);
