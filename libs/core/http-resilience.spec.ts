import {
  HttpContext,
  HttpErrorResponse,
  type HttpEvent,
  HttpEventType,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom, lastValueFrom, NEVER, Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONNECTIVITY,
  loadingInterceptor,
  LoadingIndicator,
  offlineInterceptor,
  REQUEST_TIMEOUT_MS,
  resilienceInterceptor,
  retryDelay,
} from './http-resilience';
import { API_BASE_URL } from './shell-session';

const ok = () => of<HttpEvent<unknown>>(new HttpResponse({ status: 200, body: {} }));
const networkError = () => throwError(() => new HttpErrorResponse({ status: 0 }));

function setup(online = true) {
  const injector = Injector.create({
    providers: [
      { provide: API_BASE_URL, useValue: '/api/' },
      { provide: CONNECTIVITY, useValue: { online: () => online } },
      { provide: LoadingIndicator },
    ],
  });
  const run = <T>(fn: () => T) => runInInjectionContext(injector, fn);
  return { run, loading: injector.get(LoadingIndicator) };
}

const get = (url = '/api/v1/patients', context = new HttpContext()) =>
  new HttpRequest('GET', url, { context });
const post = (url = '/api/v1/patients') => new HttpRequest('POST', url, {});

describe('resilienceInterceptor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('retries an idempotent request after network errors, at most 3 times', async () => {
    const { run } = setup();
    let calls = 0;
    const next = vi.fn(() => (++calls < 4 ? networkError() : ok()));
    const result = firstValueFrom(run(() => resilienceInterceptor(get(), next)));
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBeInstanceOf(HttpResponse);
    expect(next).toHaveBeenCalledTimes(4);
  });

  it('gives up after 3 retries with the network error', async () => {
    const { run } = setup();
    const next = vi.fn(networkError);
    const result = firstValueFrom(run(() => resilienceInterceptor(get(), next)));
    const settled = expect(result).rejects.toMatchObject({ status: 0 });
    await vi.runAllTimersAsync();
    await settled;
    expect(next).toHaveBeenCalledTimes(4);
  });

  it('never retries a write or a server answer', async () => {
    const { run } = setup();
    const write = vi.fn(networkError);
    const a = firstValueFrom(run(() => resilienceInterceptor(post(), write)));
    const settledA = expect(a).rejects.toMatchObject({ status: 0 });
    const server = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    const b = firstValueFrom(run(() => resilienceInterceptor(get(), server)));
    const settledB = expect(b).rejects.toMatchObject({ status: 500 });
    await vi.runAllTimersAsync();
    await settledA;
    await settledB;
    expect(write).toHaveBeenCalledTimes(1);
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('times out after 15 s by default and after a per-request limit', async () => {
    const { run } = setup();
    const never = () => NEVER as Observable<HttpEvent<unknown>>;
    const slow = firstValueFrom(run(() => resilienceInterceptor(post(), never)));
    const settledSlow = expect(slow).rejects.toMatchObject({ status: 0, statusText: 'Timeout' });
    await vi.advanceTimersByTimeAsync(15_000);
    await settledSlow;

    const search = get('/api/v1/patients?q=a', new HttpContext().set(REQUEST_TIMEOUT_MS, 8_000));
    const fast = firstValueFrom(run(() => resilienceInterceptor(search, never)).pipe());
    const settledFast = expect(fast).rejects.toMatchObject({ statusText: 'Timeout' });
    await vi.runAllTimersAsync();
    await settledFast;
  });

  it('keeps the deadline when a sent event and progress events keep arriving', async () => {
    const { run } = setup();
    const progress = () =>
      new Observable<HttpEvent<unknown>>((s) => {
        s.next({ type: HttpEventType.Sent });
        const id = setInterval(
          () => s.next({ type: HttpEventType.UploadProgress, loaded: 1, total: 10 }),
          5_000,
        );
        return () => clearInterval(id);
      });
    const upload = lastValueFrom(run(() => resilienceInterceptor(post(), progress)));
    const settled = expect(upload).rejects.toMatchObject({ status: 0, statusText: 'Timeout' });
    await vi.advanceTimersByTimeAsync(15_000);
    await settled;
  });

  it('leaves calls outside the Arkaa API untouched', async () => {
    const { run } = setup();
    const next = vi.fn(networkError);
    const result = firstValueFrom(run(() => resilienceInterceptor(get('/assets/x.json'), next)));
    await expect(result).rejects.toMatchObject({ status: 0 });
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('retryDelay', () => {
  it('grows exponentially with jitter of up to half the step', () => {
    expect(retryDelay(1, () => 0)).toBe(500);
    expect(retryDelay(2, () => 0)).toBe(1000);
    expect(retryDelay(3, () => 0.999)).toBeLessThan(3000);
    expect(retryDelay(3, () => 0.999)).toBeGreaterThanOrEqual(2000);
  });
});

describe('offlineInterceptor', () => {
  it('fails an API call at once while the device is offline', async () => {
    const { run } = setup(false);
    const next = vi.fn(ok);
    await expect(firstValueFrom(run(() => offlineInterceptor(get(), next)))).rejects.toMatchObject({
      status: 0,
      statusText: 'Offline',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('passes requests on while online, and non-API requests always', async () => {
    const online = setup(true);
    await expect(
      firstValueFrom(online.run(() => offlineInterceptor(get(), ok))),
    ).resolves.toBeInstanceOf(HttpResponse);
    const offline = setup(false);
    await expect(
      firstValueFrom(offline.run(() => offlineInterceptor(get('/assets/config.json'), ok))),
    ).resolves.toBeInstanceOf(HttpResponse);
  });
});

describe('loadingInterceptor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows progress only for requests longer than 300 ms', async () => {
    const { run, loading } = setup();
    const slow = () =>
      new Observable<HttpEvent<unknown>>((s) => {
        const id = setTimeout(() => {
          s.next(new HttpResponse({ status: 200 }));
          s.complete();
        }, 1_000);
        return () => clearTimeout(id);
      });
    const done = firstValueFrom(run(() => loadingInterceptor(get(), slow)));
    await vi.advanceTimersByTimeAsync(299);
    expect(loading.busy()).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(loading.busy()).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    await done;
    expect(loading.busy()).toBe(false);
  });

  it('never flickers for a fast request and clears after a failure', async () => {
    const { run, loading } = setup();
    await firstValueFrom(run(() => loadingInterceptor(get(), ok)));
    await vi.advanceTimersByTimeAsync(500);
    expect(loading.busy()).toBe(false);
    const failed = firstValueFrom(run(() => loadingInterceptor(get(), networkError)));
    await expect(failed).rejects.toBeDefined();
    expect(loading.busy()).toBe(false);
  });
});
