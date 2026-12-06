import { HttpRequest } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { isApiUrl, withArkaaHeaders } from './headers';

const context = { apiBaseUrl: '/api/', tenantId: 'tenant-1', facilityId: 'facility-1' };

describe('withArkaaHeaders', () => {
  it('adds tenant, facility, trace and idempotency headers to API writes', () => {
    const request = withArkaaHeaders(new HttpRequest('POST', '/api/v1/patients', {}), context);
    expect(request.headers.get('X-Tenant-Id')).toBe('tenant-1');
    expect(request.headers.get('X-Facility-Id')).toBe('facility-1');
    expect(request.headers.get('traceparent')).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('keeps a caller-supplied idempotency key and adds none to reads', () => {
    const post = new HttpRequest('POST', '/api/v1/x', {}).clone({
      setHeaders: { 'Idempotency-Key': 'retry-1' },
    });
    expect(withArkaaHeaders(post, context).headers.get('Idempotency-Key')).toBe('retry-1');
    const get = withArkaaHeaders(new HttpRequest('GET', '/api/v1/x'), context);
    expect(get.headers.has('Idempotency-Key')).toBe(false);
  });

  it('adds a correlation id to every API call and an idempotency key to every write', () => {
    for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
      const request = withArkaaHeaders(new HttpRequest(method, '/api/v1/x', null), context);
      expect(request.headers.get('Idempotency-Key'), method).toMatch(/^[0-9a-f-]{36}$/);
    }
    const first = withArkaaHeaders(new HttpRequest('GET', '/api/v1/x'), context);
    const second = withArkaaHeaders(new HttpRequest('GET', '/api/v1/x'), context);
    expect(first.headers.get('X-Correlation-Id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.headers.get('X-Correlation-Id')).not.toBe(second.headers.get('X-Correlation-Id'));
  });

  it('never sends Arkaa headers to other hosts', () => {
    const request = withArkaaHeaders(
      new HttpRequest('GET', 'https://maps.example.test/x'),
      context,
    );
    expect(request.headers.keys()).toEqual([]);
  });

  it('treats only the API origin and path as Arkaa API destinations', () => {
    const api = 'https://hms.example.test/api';
    expect(isApiUrl('https://hms.example.test/api/v1/x', api)).toBe(true);
    expect(isApiUrl('https://hms.example.test/api', api)).toBe(true);
    expect(isApiUrl('https://hms.example.test/apix/v1', api)).toBe(false);
    expect(isApiUrl('https://hms.example.test.attacker.test/api/v1', api)).toBe(false);
    expect(isApiUrl('https://hms.example.test@other.test/api/v1', api)).toBe(false);
    expect(isApiUrl('http://hms.example.test/api/v1', api)).toBe(false);
    expect(isApiUrl('//other.test/api/v1', '/api/')).toBe(false);
    expect(isApiUrl('/api/v1/x', '/api/')).toBe(true);
    const shared = withArkaaHeaders(new HttpRequest('GET', '/apix/v1'), context);
    expect(shared.headers.keys()).toEqual([]);
  });

  it('omits the facility header before a facility is chosen', () => {
    const request = withArkaaHeaders(new HttpRequest('GET', '/api/v1/session'), {
      ...context,
      facilityId: null,
    });
    expect(request.headers.has('X-Facility-Id')).toBe(false);
  });
});
