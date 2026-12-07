import type { HttpInterceptorFn } from '@angular/common/http';
import { errorInterceptor } from './http-errors';
import { loadingInterceptor, offlineInterceptor, resilienceInterceptor } from './http-resilience';
import { refreshOn401Interceptor } from './token-refresh';

/**
 * Frontend standard §5.1 order after the token and header interceptors: typed errors first, so
 * every failure below it (offline, timeout, network, server) reaches screens as an AppError;
 * then the single-flight refresh on 401, which sees the raw 401 and retries the request with its
 * headers (and so its idempotency key) already set; then offline, progress, and timeout with
 * retries closest to the network.
 */
export const API_INTERCEPTORS: readonly HttpInterceptorFn[] = [
  errorInterceptor,
  refreshOn401Interceptor,
  offlineInterceptor,
  loadingInterceptor,
  resilienceInterceptor,
];
