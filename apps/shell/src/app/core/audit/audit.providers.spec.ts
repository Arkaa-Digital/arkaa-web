import { HttpClient } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { API_BASE_URL, loadRuntimeConfig } from '@arkaa/core';
import {
  HttpAuditLogApi,
  HttpExportAuditApi,
  HttpRecordHistoryApi,
  InMemoryAuditLogApi,
  InMemoryExportAuditApi,
  InMemoryRecordHistoryApi,
} from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import {
  AUDIT_ROUTE_PROVIDERS,
  auditLogApi,
  exportAuditApi,
  recordHistoryApi,
} from './audit.providers';

const config = (liveApis: string[]) => ({
  authority: 'http://localhost:8080/realms/arkaa-dev',
  clientId: 'arkaa-web',
  apiBaseUrl: '/api/',
  liveApis,
});

async function load(liveApis: string[]) {
  const response = { ok: true, status: 200, json: () => Promise.resolve(config(liveApis)) };
  await loadRuntimeConfig(vi.fn().mockResolvedValue(response as Response));
}

const injector = () =>
  Injector.create({
    providers: [
      { provide: HttpClient, useValue: {} },
      { provide: API_BASE_URL, useValue: '/api/' },
    ],
  });

describe('audit route providers', () => {
  it('use the in-memory adapters unless "audit" is live', async () => {
    await load(['patients']);
    runInInjectionContext(injector(), () => {
      expect(recordHistoryApi()).toBeInstanceOf(InMemoryRecordHistoryApi);
      expect(auditLogApi()).toBeInstanceOf(InMemoryAuditLogApi);
      expect(exportAuditApi()).toBeInstanceOf(InMemoryExportAuditApi);
    });
  });

  it('use the audit service when "audit" is live', async () => {
    await load(['audit']);
    runInInjectionContext(injector(), () => {
      expect(recordHistoryApi()).toBeInstanceOf(HttpRecordHistoryApi);
      expect(auditLogApi()).toBeInstanceOf(HttpAuditLogApi);
      expect(exportAuditApi()).toBeInstanceOf(HttpExportAuditApi);
    });
    expect(AUDIT_ROUTE_PROVIDERS).toHaveLength(3);
  });
});
