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
  throwError,
} from 'rxjs';
import { isApiUrl } from './headers';
import { API_BASE_URL } from './shell-session';

const tokenOf = (request: HttpRequest<unknown>) =>
  request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? null;

/** One token refresh at a time; requests that fail meanwhile wait for it (frontend standard §5.1 (2)). */
@Injectable({ providedIn: 'root' })
export class TokenRefresh {
  private readonly oidc = inject(OidcSecurityService);
  private inFlight: Observable<string> | null = null;
  private latest: string | null = null;

  /** A fresh access token for a request refused with `used`; refreshes only when `used` is current. */
  tokenAfter(used: string | null): Observable<string> {
    if (this.latest && used !== this.latest) return of(this.latest);
    this.inFlight ??= this.oidc.forceRefreshSession().pipe(
      map((result) => {
        if (!result?.isAuthenticated || !result.accessToken) throw new Error('refresh failed');
        this.latest = result.accessToken;
        return result.accessToken;
      }),
      finalize(() => (this.inFlight = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.inFlight;
  }
}

/**
 * Runs right after the OIDC token interceptor: on 401 from the Arkaa API it refreshes the session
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
