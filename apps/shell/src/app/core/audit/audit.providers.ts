import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_BASE_URL, httpClientSend, isLiveApi } from '@arkaa/core';
import {
  AuditLogApi,
  type AuditSend,
  ExportAuditApi,
  HttpAuditLogApi,
  HttpExportAuditApi,
  HttpRecordHistoryApi,
  InMemoryAuditLogApi,
  InMemoryExportAuditApi,
  InMemoryRecordHistoryApi,
  RecordHistoryApi,
} from '@arkaa/ui';

/** The audit service (CORE-047) when the runtime config lists "audit" in liveApis. */
const live = (): { send: AuditSend; base: string } | null =>
  isLiveApi('audit')
    ? { send: httpClientSend(inject(HttpClient)), base: inject(API_BASE_URL) }
    : null;

export function recordHistoryApi(): RecordHistoryApi {
  const audit = live();
  return audit ? new HttpRecordHistoryApi(audit.send, audit.base) : new InMemoryRecordHistoryApi();
}

export function auditLogApi(): AuditLogApi {
  const audit = live();
  return audit ? new HttpAuditLogApi(audit.send, audit.base) : new InMemoryAuditLogApi();
}

export function exportAuditApi(): ExportAuditApi {
  const audit = live();
  return audit ? new HttpExportAuditApi(audit.send, audit.base) : new InMemoryExportAuditApi();
}

/**
 * Record history, audit log and export registration for a route (WEB-037): live with "audit" in
 * liveApis, otherwise in-memory adapters with no data (no synthetic audit entries are invented).
 */
export const AUDIT_ROUTE_PROVIDERS = [
  { provide: RecordHistoryApi, useFactory: recordHistoryApi },
  { provide: AuditLogApi, useFactory: auditLogApi },
  { provide: ExportAuditApi, useFactory: exportAuditApi },
];
