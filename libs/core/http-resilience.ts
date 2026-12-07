import {
  HttpContextToken,
  HttpErrorResponse,
  type HttpEvent,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { defer, finalize, Observable, retry, throwError, timer } from 'rxjs';
import { isApiUrl } from './headers';
import { API_BASE_URL } from './shell-session';

/** Frontend standard §5.1: per-request timeout in ms (default 15 s; search screens use 8 s). */
export const REQUEST_TIMEOUT_MS = new HttpContextToken<number>(() => 15_000);

const MAX_RETRIES = 3;
const IDEMPOTENT = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOADING_AFTER_MS = 300;

/** Whether the device has a network connection; a token so tests and the offline engine can swap it. */
export const CONNECTIVITY = new InjectionToken<{ online(): boolean }>('Arkaa connectivity', {
  factory: () => ({ online: () => globalThis.navigator?.onLine ?? true }),
});

/** Exponential backoff with jitter: 500 ms, 1 s, 2 s, plus up to half of the step. */
export function retryDelay(attempt: number, random: () => number = Math.random): number {
  const step = 500 * 2 ** (attempt - 1);
  return Math.floor(step + random() * (step / 2));
}

const failure = (request: HttpRequest<unknown>, statusText: string) =>
  new HttpErrorResponse({ status: 0, statusText, url: request.url });

const forApi = (request: HttpRequest<unknown>) => isApiUrl(request.url, inject(API_BASE_URL));

/**
 * §5.1 (4): while the device is known to be offline, API calls fail at once as a network error.
 * Routing writes to the outbox follows with the offline engine (§7.4).
 */
export const offlineInterceptor: HttpInterceptorFn = (request, next) => {
  if (forApi(request) && !inject(CONNECTIVITY).online()) {
    return throwError(() => failure(request, 'Offline'));
  }
  return next(request);
};

/** Fails `source` with `error()` when it has not completed `ms` after subscription. */
export function withDeadline<T>(source: Observable<T>, ms: number, error: () => unknown) {
  return new Observable<T>((subscriber) => {
    const id = setTimeout(() => subscriber.error(error()), ms);
    const inner = source.subscribe(subscriber);
    return () => {
      clearTimeout(id);
      inner.unsubscribe();
    };
  });
}

/**
 * §5.1 timeouts and retries: every API call has a timeout; only idempotent requests are retried,
 * only after network errors (status 0), at most 3 times with backoff and jitter.
 */
export const resilienceInterceptor: HttpInterceptorFn = (request, next) => {
  if (!forApi(request)) return next(request);
  const limit = request.context.get(REQUEST_TIMEOUT_MS);
  // One deadline per attempt, counted from the start: neither a request-sent event followed by
  // silence nor a stream of progress events keeps the request open past the limit.
  const attempt = withDeadline(
    defer(() => next(request)),
    limit,
    () => failure(request, 'Timeout'),
  );
  if (!IDEMPOTENT.has(request.method)) return attempt;
  return attempt.pipe(
    retry({
      count: MAX_RETRIES,
      delay: (error: unknown, count) =>
        error instanceof HttpErrorResponse && error.status === 0
          ? timer(retryDelay(count))
          : throwError(() => error),
    }),
  );
};

/** §5.1 (6): global progress, shown only while an API call has run longer than 300 ms. */
@Injectable({ providedIn: 'root' })
export class LoadingIndicator {
  private readonly slow = signal(0);
  /** True while at least one API call has been running for more than 300 ms. */
  readonly busy = () => this.slow() > 0;

  track<T>(source: Observable<T>): Observable<T> {
    return defer(() => {
      let counted = false;
      const id = setTimeout(() => {
        counted = true;
        this.slow.update((n) => n + 1);
      }, LOADING_AFTER_MS);
      return source.pipe(
        finalize(() => {
          clearTimeout(id);
          if (counted) this.slow.update((n) => n - 1);
        }),
      );
    });
  }
}

export const loadingInterceptor: HttpInterceptorFn = (request, next) =>
  forApi(request)
    ? inject(LoadingIndicator).track<HttpEvent<unknown>>(next(request))
    : next(request);
