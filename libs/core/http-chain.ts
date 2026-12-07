import type { HttpInterceptorFn } from '@angular/common/http';
import { errorInterceptor } from './http-errors';
import { loadingInterceptor, offlineInterceptor, resilienceInterceptor } from './http-resilience';

/**
 * Frontend standard §5.1 order after the token and header interceptors: typed errors first, so
 * every failure below it (offline, timeout, network, server) reaches screens as an AppError;
 * then offline, progress, and timeout with retries closest to the network.
 */
export const API_INTERCEPTORS: readonly HttpInterceptorFn[] = [
  errorInterceptor,
  offlineInterceptor,
  loadingInterceptor,
  resilienceInterceptor,
];
