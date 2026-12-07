import {
  HttpErrorResponse,
  type HttpEvent,
  HttpEventType,
  type HttpHandlerFn,
  type HttpInterceptorFn,
  HttpHeaders,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import {
  concat,
  firstValueFrom,
  lastValueFrom,
  NEVER,
  type Observable,
  of,
  throwError,
} from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withArkaaHeaders } from './headers';
import { API_INTERCEPTORS } from './http-chain';
import { AppError } from './http-errors';
import { CONNECTIVITY, LoadingIndicator } from './http-resilience';
import { API_BASE_URL } from './shell-session';
import { TokenRefresh } from './token-refresh';

/** The active sign-in's access token: 'old' until a refresh stores 'new', as the OIDC client does. */
let token = 'old';
const refreshed = () => {
  token = 'new';
  return of({ isAuthenticated: true, accessToken: 'new' });
};
const active = () => of(token);

/** The registered chain after the token interceptor: Arkaa headers, then API_INTERCEPTORS. */
function chain(
  online: boolean,
  backend: HttpHandlerFn,
  oidc: object = { getAccessToken: active, forceRefreshSession: vi.fn(refreshed) },
) {
  const injector = Injector.create({
    providers: [
      { provide: API_BASE_URL, useValue: '/api/' },
      { provide: CONNECTIVITY, useValue: { online: () => online } },
      { provide: LoadingIndicator },
      { provide: OidcSecurityService, useValue: oidc },
      { provide: TokenRefresh },
    ],
  });
  const headers: HttpInterceptorFn = (request, next) =>
    next(withArkaaHeaders(request, { apiBaseUrl: '/api/', tenantId: null, facilityId: null }));
  const handle = [headers, ...API_INTERCEPTORS].reduceRight<HttpHandlerFn>(
    (next, interceptor: HttpInterceptorFn) => (request) =>
      runInInjectionContext(injector, () => interceptor(request, next)),
    backend,
  );
  return (request: HttpRequest<unknown>) => runInInjectionContext(injector, () => handle(request));
}

const get = () => new HttpRequest('GET', '/api/v1/patients');

describe('API interceptor chain', () => {
  beforeEach(() => {
    token = 'old';
  });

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

  it('refreshes an expired token on 401 and retries a write with the same idempotency key', async () => {
    const backend = vi.fn((request: HttpRequest<unknown>) =>
      request.headers.get('Authorization') === 'Bearer new'
        ? of<HttpEvent<unknown>>(new HttpResponse({ status: 201 }))
        : throwError(() => new HttpErrorResponse({ status: 401 })),
    );
    token = 'old';
    const oidc = { getAccessToken: active, forceRefreshSession: vi.fn(refreshed) };
    const write = new HttpRequest(
      'POST',
      '/api/v1/patients',
      {},
      {
        headers: new HttpHeaders({ Authorization: 'Bearer old' }),
      },
    );
    await expect(firstValueFrom(chain(true, backend, oidc)(write))).resolves.toBeInstanceOf(
      HttpResponse,
    );
    expect(oidc.forceRefreshSession).toHaveBeenCalledOnce();
    const [first, retry] = backend.mock.calls.map(([request]) => request);
    expect(first!.headers.get('Idempotency-Key')).toBeTruthy();
    expect(retry!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
  });

  it('reports a refused refresh as a typed unauthenticated error', async () => {
    const backend = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 401 })));
    const oidc = {
      getAccessToken: active,
      forceRefreshSession: vi.fn(() => of({ isAuthenticated: false, accessToken: '' })),
    };
    await expect(firstValueFrom(chain(true, backend, oidc)(get()))).rejects.toMatchObject({
      kind: 'unauthenticated',
      status: 401,
    });
  });
});
