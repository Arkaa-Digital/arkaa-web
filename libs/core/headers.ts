import type { HttpRequest } from '@angular/common/http';

export interface RequestContext {
  apiBaseUrl: string;
  tenantId: string | null;
  facilityId: string | null;
}

const hex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const pageOrigin = () => globalThis.location?.origin ?? 'http://localhost';

/** True only when `url` has the API's origin and sits under its path ('/api' matches '/api/x', not '/apix'). */
export function isApiUrl(url: string, apiBaseUrl: string): boolean {
  let target: URL;
  let api: URL;
  try {
    target = new URL(url, pageOrigin());
    api = new URL(apiBaseUrl, pageOrigin());
  } catch {
    return false;
  }
  if (target.origin !== api.origin) return false;
  const base = api.pathname.endsWith('/') ? api.pathname : `${api.pathname}/`;
  return target.pathname === base.slice(0, -1) || target.pathname.startsWith(base);
}

/** Standard request headers from conventions/coding.md, added only to Arkaa API calls. */
export function withArkaaHeaders<T>(request: HttpRequest<T>, context: RequestContext) {
  if (!isApiUrl(request.url, context.apiBaseUrl)) return request;
  const headers: Record<string, string> = {
    traceparent: `00-${hex(16)}-${hex(8)}-01`,
    'X-Correlation-Id': crypto.randomUUID(),
  };
  if (context.tenantId) headers['X-Tenant-Id'] = context.tenantId;
  if (context.facilityId) headers['X-Facility-Id'] = context.facilityId;
  // Frontend standard §5.1 (3): every non-GET write carries a key; a retry reuses the caller's key.
  if (!SAFE_METHODS.has(request.method) && !request.headers.has('Idempotency-Key')) {
    headers['Idempotency-Key'] = crypto.randomUUID();
  }
  return request.clone({ setHeaders: headers });
}
