import { Injectable } from '@angular/core';

/** Audit contract (CORE-047) shapes of one record's history. */
export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'VIEW'
  | 'PRINT'
  | 'EXPORT'
  | 'SIGN'
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'BREAK_GLASS';
export type AuditSource = 'SCREEN' | 'IMPORT' | 'API' | 'SYSTEM';

/** One changed field; a masked field carries neither value. */
export interface AuditChange {
  field: string;
  label: string;
  masked: boolean;
  before?: string;
  after?: string;
}

export interface AuditEvent {
  id: string;
  occurredAt: string;
  action: AuditAction;
  source: AuditSource;
  actor: {
    userId?: string | null;
    displayName?: string;
    type?: 'USER' | 'SYSTEM' | 'SERVICE' | 'SUPPORT' | 'AGENT';
  };
  changes: AuditChange[];
  reason?: string | null;
  moduleCode?: string;
  entityType?: string;
  entityId?: string | null;
}

/** Up to 50 events, newest first. */
export interface AuditPage {
  items: AuditEvent[];
  nextCursor: string | null;
}

/** Port to `GET /api/v1/audit/records/{entityType}/{entityId}/history`. */
export abstract class RecordHistoryApi {
  abstract history(entityType: string, entityId: string, cursor: string | null): Promise<AuditPage>;
}

/** Events per page of the history, as the audit service serves them. */
export const HISTORY_PAGE_SIZE = 50;

/** In-memory adapter for the gallery, tests and synthetic screens until WEB-037. */
@Injectable()
export class InMemoryRecordHistoryApi extends RecordHistoryApi {
  private readonly events = new Map<string, AuditEvent[]>();

  /** Adds events of a record (any order); they are served newest first. */
  seed(entityType: string, entityId: string, events: AuditEvent[]) {
    const key = `${entityType}/${entityId}`;
    const all = [...(this.events.get(key) ?? []), ...events];
    all.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    this.events.set(key, all);
  }

  override async history(entityType: string, entityId: string, cursor: string | null) {
    const all = this.events.get(`${entityType}/${entityId}`) ?? [];
    const from = Number(cursor ?? 0);
    const to = from + HISTORY_PAGE_SIZE;
    return { items: all.slice(from, to), nextCursor: to < all.length ? String(to) : null };
  }
}

/** One History tab entry as shown (standard 04 §8). */
export interface HistoryEntry {
  id: string;
  /** DD-MM-YYYY HH:mm in the facility time zone. */
  when: string;
  who: string;
  action: string;
  /** "Name: Cardiology -> Heart care", or "Mobile changed" for a sensitive field. */
  changes: string[];
  /** "Import" or "System" when the entry did not come from a screen or a person. */
  source: string | null;
  reason: string | null;
}

/** Actions the History tab shows; views and sign-ins stay in the audit log only. */
const SHOWN: Partial<Record<AuditAction, string>> = {
  CREATE: 'Created',
  UPDATE: 'Changed',
  DELETE: 'Deleted',
  PRINT: 'Printed',
  EXPORT: 'Exported',
  SIGN: 'Signed',
};

const ACTIVE_FIELDS = new Set(['active', 'status']);
const INACTIVE = new Set(['false', 'inactive', 'deactivated']);
const ACTIVE = new Set(['true', 'active']);

/** DD-MM-YYYY HH:mm of an instant in a time zone (24-hour clock). */
export function dateTime(instant: string, timeZone: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')}-${part('month')}-${part('year')} ${part('hour')}:${part('minute')}`;
}

function actionLabel(event: AuditEvent): string | null {
  const label = SHOWN[event.action];
  if (!label) return null;
  const change = event.changes[0];
  if (event.action !== 'UPDATE' || event.changes.length !== 1 || !change) return label;
  if (change.masked || !ACTIVE_FIELDS.has(change.field)) return label;
  const after = (change.after ?? '').toLowerCase();
  if (INACTIVE.has(after)) return 'Deactivated';
  if (ACTIVE.has(after)) return 'Reactivated';
  return label;
}

const shown = (value: string | undefined) =>
  value === undefined || value === '' ? '(empty)' : value;

function changeText(change: AuditChange): string {
  if (change.masked) return `${change.label} changed`;
  return `${change.label}: ${shown(change.before)} -> ${shown(change.after)}`;
}

function who(event: AuditEvent): string {
  const name = event.actor.displayName?.trim();
  if (name) return name;
  return event.actor.type === 'SYSTEM' || event.source === 'SYSTEM' ? 'System' : 'Staff member';
}

/**
 * History tab entries, newest first as served: when, who, the action and the changed fields
 * ("old -> new"); a sensitive field shows only that it changed. Views, sign-ins and emergency
 * access are left out (they stay in the audit log for `AUD.LOG.VIEW`). Creations list no fields.
 */
export function historyEntries(events: AuditEvent[], timeZone: string): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  for (const event of events) {
    const action = actionLabel(event);
    if (!action) continue;
    entries.push({
      id: event.id,
      when: dateTime(event.occurredAt, timeZone),
      who: who(event),
      action,
      changes: event.action === 'UPDATE' ? event.changes.map(changeText) : [],
      source: event.source === 'IMPORT' ? 'Import' : event.source === 'SYSTEM' ? 'System' : null,
      reason: event.reason?.trim() || null,
    });
  }
  return entries;
}

/** The two stamps of a record, as its service returns them. */
export interface RecordStamps {
  createdBy: string;
  createdAt: string;
  changedBy?: string | null;
  changedAt?: string | null;
}

/**
 * The view drawer's footer (standard 04 §6): "Created by A on DD-MM-YYYY HH:mm · Last changed by
 * B on DD-MM-YYYY HH:mm", in the facility time zone; the second half only once it was changed.
 */
export function recordFooter(stamps: RecordStamps, timeZone: string): string {
  const created = `Created by ${stamps.createdBy || 'Staff member'} on ${dateTime(stamps.createdAt, timeZone)}`;
  if (!stamps.changedAt) return created;
  const changed = dateTime(stamps.changedAt, timeZone);
  return `${created} · Last changed by ${stamps.changedBy || 'Staff member'} on ${changed}`;
}
