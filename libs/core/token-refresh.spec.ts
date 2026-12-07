import {
  HttpErrorResponse,
  type HttpEvent,
  type HttpHandlerFn,
  HttpHeaders,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { firstValueFrom, forkJoin, Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from './shell-session';
import { refreshOn401Interceptor, TokenRefresh } from './token-refresh';

const bearer = (request: HttpRequest<unknown>) => request.headers.get('Authorization');
const unauthorized = () => throwError(() => new HttpErrorResponse({ status: 401 }));
const ok = () => of<HttpEvent<unknown>>(new HttpResponse({ status: 200 }));

function setup(refresh: () => Observable<unknown>) {
  const oidc = { forceRefreshSession: vi.fn(refresh) };
  const injector = Injector.create({
    providers: [
      { provide: API_BASE_URL, useValue: '/api/' },
      { provide: OidcSecurityService, useValue: oidc },
      { provide: TokenRefresh },
    ],
  });
  const call = (request: HttpRequest<unknown>, next: HttpHandlerFn) =>
    runInInjectionContext(injector, () => refreshOn401Interceptor(request, next));
  return { oidc, call };
}

const api = (token = 'old') =>
  new HttpRequest('GET', '/api/v1/me', {
    headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
  });

/** Server double: 401 for the old token, 200 for the new one. */
const server = vi.fn((request: HttpRequest<unknown>) =>
  bearer(request) === 'Bearer new' ? ok() : unauthorized(),
);

describe('refreshOn401Interceptor', () => {
  it('refreshes once on 401 and retries the request once with the new token', async () => {
    server.mockClear();
    const { oidc, call } = setup(() => of({ isAuthenticated: true, accessToken: 'new' }));
    await expect(firstValueFrom(call(api(), server))).resolves.toBeInstanceOf(HttpResponse);
    expect(oidc.forceRefreshSession).toHaveBeenCalledOnce();
    expect(server).toHaveBeenCalledTimes(2);
    expect(bearer(server.mock.calls[1]![0])).toBe('Bearer new');
  });

  it('shares one refresh between concurrent requests', async () => {
    server.mockClear();
    const done = new Subject<unknown>();
    const { oidc, call } = setup(() => done);
    const all = firstValueFrom(forkJoin([call(api(), server), call(api(), server)]));
    done.next({ isAuthenticated: true, accessToken: 'new' });
    done.complete();
    await expect(all).resolves.toHaveLength(2);
    expect(oidc.forceRefreshSession).toHaveBeenCalledOnce();
  });

  it('retries a late request that still carries the old token without a second refresh', async () => {
    server.mockClear();
    const { oidc, call } = setup(() => of({ isAuthenticated: true, accessToken: 'new' }));
    await firstValueFrom(call(api(), server));
    await firstValueFrom(call(api('old'), server));
    expect(oidc.forceRefreshSession).toHaveBeenCalledOnce();
  });

  it('passes the original 401 on when the refresh fails or the retry is refused again', async () => {
    const failed = setup(() => of({ isAuthenticated: false, accessToken: '' }));
    await expect(firstValueFrom(failed.call(api(), unauthorized))).rejects.toMatchObject({
      status: 401,
    });
    const refused = vi.fn(unauthorized);
    const again = setup(() => of({ isAuthenticated: true, accessToken: 'new' }));
    await expect(firstValueFrom(again.call(api(), refused))).rejects.toMatchObject({
      status: 401,
    });
    expect(refused).toHaveBeenCalledTimes(2);
  });

  it('does not touch other failures or calls outside the Arkaa API', async () => {
    const { oidc, call } = setup(() => of({ isAuthenticated: true, accessToken: 'new' }));
    const forbidden = () => throwError(() => new HttpErrorResponse({ status: 403 }));
    await expect(firstValueFrom(call(api(), forbidden))).rejects.toMatchObject({ status: 403 });
    const keycloak = new HttpRequest('GET', 'http://localhost:8080/realms/x/certs');
    await expect(firstValueFrom(call(keycloak, unauthorized))).rejects.toMatchObject({
      status: 401,
    });
    expect(oidc.forceRefreshSession).not.toHaveBeenCalled();
  });

  it('never hands a token from an earlier session to a new sign-in', async () => {
    let issued = 0;
    const { oidc, call } = setup(() => of({ isAuthenticated: true, accessToken: `t${++issued}` }));
    const accepts = (token: string) =>
      vi.fn((request: HttpRequest<unknown>) =>
        bearer(request) === `Bearer ${token}` ? ok() : unauthorized(),
      );
    await firstValueFrom(call(api('first-session'), accepts('t1')));
    // Sign-out, then sign-in: the new session's token expires and is refused.
    const second = accepts('t2');
    await expect(firstValueFrom(call(api('second-session'), second))).resolves.toBeInstanceOf(
      HttpResponse,
    );
    expect(oidc.forceRefreshSession).toHaveBeenCalledTimes(2);
    expect(bearer(second.mock.calls[1]![0])).toBe('Bearer t2');
  });
});
