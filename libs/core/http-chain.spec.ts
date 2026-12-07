import {
  type HttpEvent,
  HttpEventType,
  type HttpHandlerFn,
  type HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { concat, firstValueFrom, lastValueFrom, NEVER, type Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_INTERCEPTORS } from './http-chain';
import { AppError } from './http-errors';
import { CONNECTIVITY, LoadingIndicator } from './http-resilience';
import { API_BASE_URL } from './shell-session';

function chain(online: boolean, backend: HttpHandlerFn) {
  const injector = Injector.create({
    providers: [
      { provide: API_BASE_URL, useValue: '/api/' },
      { provide: CONNECTIVITY, useValue: { online: () => online } },
      { provide: LoadingIndicator },
    ],
  });
  const handle = API_INTERCEPTORS.reduceRight<HttpHandlerFn>(
    (next, interceptor: HttpInterceptorFn) => (request) =>
      runInInjectionContext(injector, () => interceptor(request, next)),
    backend,
  );
  return (request: HttpRequest<unknown>) => runInInjectionContext(injector, () => handle(request));
}

const get = () => new HttpRequest('GET', '/api/v1/patients');

describe('API interceptor chain', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reports an offline request as a typed network error without calling the server', async () => {
    const backend = vi.fn(() => of<HttpEvent<unknown>>(new HttpResponse({ status: 200 })));
    const result = firstValueFrom(chain(false, backend)(get()));
    await expect(result).rejects.toBeInstanceOf(AppError);
    await expect(result).rejects.toMatchObject({ kind: 'network', status: 0 });
    expect(backend).not.toHaveBeenCalled();
  });

  it('times out a request the server stalls after dispatch, as a typed network error', async () => {
    const sentThenNothing = () =>
      concat(of<HttpEvent<unknown>>({ type: HttpEventType.Sent }), NEVER) as Observable<
        HttpEvent<unknown>
      >;
    const backend = vi.fn(sentThenNothing);
    const result = lastValueFrom(chain(true, backend)(new HttpRequest('POST', '/api/v1/x', {})));
    const settled = expect(result).rejects.toMatchObject({ kind: 'network', status: 0 });
    await vi.advanceTimersByTimeAsync(15_000);
    await settled;
  });
});
