import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import {
  catchError,
  finalize,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { isApiUrl } from './headers';
import { API_BASE_URL } from './shell-session';

const tokenOf = (request: HttpRequest<unknown>) =>
  request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? null;

/**
 * One token refresh at a time; requests that fail meanwhile wait for it (frontend standard §5.1 (2)).
 * State is bound to the token lineage: a refreshed token is reused only by requests that carried
 * the token it replaced, so a new sign-in never receives a token from an earlier session.
 * A request refused with a token that is neither the active one nor the one it replaced belongs to
 * an earlier sign-in: it is neither refreshed nor retried.
 */
@Injectable({ providedIn: 'root' })
export class TokenRefresh {
  private readonly oidc = inject(OidcSecurityService);
  private inFlight: Observable<string> | null = null;
  private inFlightFor: string | null = null;
  private replaced: string | null = null;
  private latest: string | null = null;

  /** A fresh access token for a request refused with `used`; refreshes unless `used` was already replaced. */
  tokenAfter(used: string | null): Observable<string> {
    return this.oidc.getAccessToken().pipe(
      take(1),
      switchMap((current) =>
        this.forSession(used, current || null).pipe(switchMap((token) => this.stillActive(token))),
      ),
    );
  }

  /**
   * The refreshed token is used only while it is still the active token: after a sign-out (no token)
   * or a new sign-in during the refresh, waiting requests get their original 401 and are not retried.
   */
  private stillActive(token: string): Observable<string> {
    return this.oidc.getAccessToken().pipe(
      take(1),
      map((active) => {
        if (active !== token) throw new Error('sign-in changed during refresh');
        return token;
      }),
    );
  }

  private forSession(used: string | null, current: string | null): Observable<string> {
    if (used === null || current === null) {
      return throwError(() => new Error('no active session'));
    }
    if (used === this.replaced && this.latest === current) return of(current);
    if (used !== current) return throwError(() => new Error('request from an earlier session'));
    if (this.inFlight && this.inFlightFor === used) return this.inFlight;
    this.inFlightFor = used;
    const refresh: Observable<string> = this.oidc.forceRefreshSession().pipe(
      map((result) => {
        if (!result?.isAuthenticated || !result.accessToken) throw new Error('refresh failed');
        this.replaced = used;
        this.latest = result.accessToken;
        return result.accessToken;
      }),
      finalize(() => {
        if (this.inFlight === refresh) {
          this.inFlight = null;
          this.inFlightFor = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.inFlight = refresh;
    return refresh;
  }
}

/**
 * Runs inside the typed-error interceptor and after the header interceptor: on 401 from the Arkaa API it refreshes the session
 * once (shared by concurrent requests) and retries the request once with the new token. When the
 * refresh fails or the retry is refused, the caller gets the original 401.
 */
export const refreshOn401Interceptor: HttpInterceptorFn = (request, next) => {
  if (!isApiUrl(request.url, inject(API_BASE_URL))) return next(request);
  const refresh = inject(TokenRefresh);
  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return refresh.tokenAfter(tokenOf(request)).pipe(
        catchError(() => throwError(() => error)),
        switchMap((token) =>
          next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })),
        ),
      );
    }),
  );
};
