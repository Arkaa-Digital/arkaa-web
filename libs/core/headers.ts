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

/** Standard request headers from conventions/coding.md, added only to Arkaa API calls. */
export function withArkaaHeaders<T>(request: HttpRequest<T>, context: RequestContext) {
  if (!request.url.startsWith(context.apiBaseUrl)) return request;
  const headers: Record<string, string> = { traceparent: `00-${hex(16)}-${hex(8)}-01` };
  if (context.tenantId) headers['X-Tenant-Id'] = context.tenantId;
  if (context.facilityId) headers['X-Facility-Id'] = context.facilityId;
  if (request.method === 'POST' && !request.headers.has('Idempotency-Key')) {
    headers['Idempotency-Key'] = crypto.randomUUID();
  }
  return request.clone({ setHeaders: headers });
}
