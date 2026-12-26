import { ExportAuditApi, type ExportRegistration } from '../table/export-audit';
import { type AuditLogFilter, AuditLogApi, AuditRefused, checkAuditRange } from './audit-log';
import {
  type AuditAction,
  type AuditChange,
  type AuditEvent,
  type AuditPage,
  type AuditSource,
  RecordHistoryApi,
} from './record-history';

/** One HTTP call, shaped like `@arkaa/core`'s `HttpSend` so the shell's sender fits. */
export interface AuditCall {
  method: 'GET' | 'POST';
  url: string;
  body?: unknown;
}
export type AuditSend = (call: AuditCall) => Promise<{ status: number; body: unknown }>;

type Json = Record<string, unknown>;

const ACTIONS = new Set<AuditAction>([
  'CREATE',
  'UPDATE',
  'DELETE',
  'VIEW',
  'PRINT',
  'EXPORT',
  'SIGN',
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'BREAK_GLASS',
]);
const SOURCES = new Set<AuditSource>(['SCREEN', 'IMPORT', 'API', 'SYSTEM']);
const ACTOR_TYPES = new Set(['USER', 'SYSTEM', 'SERVICE', 'SUPPORT', 'AGENT']);

const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
const json = (value: unknown): Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};

/** A change as served; a masked change keeps no value even if one was sent. */
function change(value: unknown): AuditChange | null {
  const body = json(value);
  const field = text(body['field']);
  if (!field) return null;
  const masked = body['masked'] !== false;
  const out: AuditChange = { field, label: text(body['label']) || field, masked };
  if (!masked) {
    const before = text(body['before']);
    const after = text(body['after']);
    if (before !== undefined) out.before = before;
    if (after !== undefined) out.after = after;
  }
  return out;
}

/** An event as served, or null when it lacks what the History tab and audit log need. */
export function auditEvent(value: unknown): AuditEvent | null {
  const body = json(value);
  const id = text(body['id']);
  const occurredAt = text(body['occurredAt']);
  const action = text(body['action']) as AuditAction | undefined;
  if (!id || !occurredAt || !action || !ACTIONS.has(action)) return null;
  const source = text(body['source']) as AuditSource | undefined;
  const actor = json(body['actor']);
  const type = text(actor['type']);
  const changes = Array.isArray(body['changes']) ? body['changes'] : [];
  const name = text(actor['displayName']);
  const event: AuditEvent = {
    id,
    occurredAt,
    action,
    source: source && SOURCES.has(source) ? source : 'API',
    actor: { userId: text(actor['userId']) ?? null },
    changes: changes.map(change).filter((c): c is AuditChange => c !== null),
    reason: text(body['reason']) ?? null,
  };
  if (name) event.actor.displayName = name;
  if (type && ACTOR_TYPES.has(type))
    event.actor.type = type as NonNullable<AuditEvent['actor']['type']>;
  const moduleCode = text(body['moduleCode']);
  const entityType = text(body['entityType']);
  if (moduleCode) event.moduleCode = moduleCode;
  if (entityType) event.entityType = entityType;
  if (body['entityId'] !== undefined) event.entityId = text(body['entityId']) ?? null;
  return event;
}

export function auditPage(value: unknown): AuditPage {
  const body = json(value);
  const items = Array.isArray(body['items']) ? body['items'] : [];
  return {
    items: items.map(auditEvent).filter((e): e is AuditEvent => e !== null),
    nextCursor: text(body['nextCursor']) ?? null,
  };
}

function refusal(status: number, what: string): AuditRefused {
  if (status === 401 || status === 403) {
    return new AuditRefused('not-allowed', `You do not have access to ${what}.`);
  }
  if (status === 400) return new AuditRefused('invalid', `The request for ${what} is not valid.`);
  return new AuditRefused('unavailable', `The audit service could not answer for ${what}.`);
}

const ok = (status: number) => status >= 200 && status < 300;

/** CORE-047 `recordHistory`; no visible history (404) is an empty history. */
export class HttpRecordHistoryApi extends RecordHistoryApi {
  constructor(
    private readonly send: AuditSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  override async history(entityType: string, entityId: string, cursor: string | null) {
    const path = `${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/history`;
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const url = `${this.apiBaseUrl}v1/audit/records/${path}${query}`;
    const reply = await this.send({ method: 'GET', url });
    if (ok(reply.status)) return auditPage(reply.body);
    if (reply.status === 404) return { items: [], nextCursor: null };
    throw refusal(reply.status, 'this record history');
  }
}

/** CORE-047 `auditEvents`; a range the service would refuse is refused before the call. */
export class HttpAuditLogApi extends AuditLogApi {
  constructor(
    private readonly send: AuditSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  override async events(filter: AuditLogFilter, cursor: string | null): Promise<AuditPage> {
    checkAuditRange(filter);
    const query = new URLSearchParams({ from: filter.from, to: filter.to });
    if (filter.moduleCode) query.set('moduleCode', filter.moduleCode);
    if (filter.actorUserId) query.set('actorUserId', filter.actorUserId);
    for (const action of filter.actions ?? []) query.append('action', action);
    if (filter.entityType) query.set('entityType', filter.entityType);
    if (filter.entityId) query.set('entityId', filter.entityId);
    if (cursor) query.set('cursor', cursor);
    const reply = await this.send({
      method: 'GET',
      url: `${this.apiBaseUrl}v1/audit/events?${query.toString()}`,
    });
    if (ok(reply.status)) return auditPage(reply.body);
    throw refusal(reply.status, 'the audit log');
  }
}

/** CORE-047 `registerExport`; without an export id nothing is fetched. */
export class HttpExportAuditApi extends ExportAuditApi {
  constructor(
    private readonly send: AuditSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  override async register(registration: ExportRegistration): Promise<{ exportId: string }> {
    const reply = await this.send({
      method: 'POST',
      url: `${this.apiBaseUrl}v1/audit/exports`,
      body: registration,
    });
    const exportId = text(json(reply.body)['exportId']);
    if (ok(reply.status) && exportId) return { exportId };
    throw refusal(ok(reply.status) ? 502 : reply.status, 'this export');
  }
}
