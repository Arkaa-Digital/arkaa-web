import { Injectable } from '@angular/core';
import {
  type AuditAction,
  type AuditEvent,
  type AuditPage,
  HISTORY_PAGE_SIZE,
} from './record-history';

/** Longest range the audit log searches, in days, both ends included (CORE-047). */
export const AUDIT_MAX_DAYS = 92;
/** Days the Audit log screen shows before the user picks a range: today and the 6 before. */
export const AUDIT_DEFAULT_DAYS = 7;

/** Audit log search (`GET /api/v1/audit/events`); dates are UTC calendar dates, both included. */
export interface AuditLogFilter {
  from: string;
  to: string;
  moduleCode?: string;
  actorUserId?: string;
  actions?: AuditAction[];
  entityType?: string;
  entityId?: string;
}

/** Why the audit service did not answer a request. */
export type AuditRefusal = 'not-allowed' | 'invalid' | 'unavailable';

export class AuditRefused extends Error {
  constructor(
    readonly reason: AuditRefusal,
    message: string,
  ) {
    super(message);
    this.name = 'AuditRefused';
  }
}

/** Port to the audit log of the tenant (`AUD.LOG.VIEW`). */
export abstract class AuditLogApi {
  abstract events(filter: AuditLogFilter, cursor: string | null): Promise<AuditPage>;
}

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Milliseconds of a `yyyy-mm-dd` UTC date; NaN for any other text or an impossible date. */
function day(date: string): number {
  if (!DATE.test(date)) return Number.NaN;
  const ms = Date.parse(`${date}T00:00:00Z`);
  // 2026-02-30 would roll over into March; only dates that read back the same are real.
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms : Number.NaN;
}
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Days from `from` to `to`, both included; NaN when either is not a `yyyy-mm-dd` date. */
export function auditDays(from: string, to: string): number {
  return (day(to) - day(from)) / DAY_MS + 1;
}

/** The default range ending `today` (`yyyy-mm-dd`): the last 7 days, today included. */
export function defaultAuditRange(today: string): { from: string; to: string } {
  return { from: iso(day(today) - (AUDIT_DEFAULT_DAYS - 1) * DAY_MS), to: today };
}

/** Refuses a range the service would refuse, before any call: bad dates, reversed, over 92 days. */
export function checkAuditRange(filter: Pick<AuditLogFilter, 'from' | 'to'>): void {
  const days = auditDays(filter.from, filter.to);
  if (!Number.isFinite(days)) throw new AuditRefused('invalid', 'Choose a from and a to date.');
  if (days < 1) throw new AuditRefused('invalid', 'The from date is after the to date.');
  if (days > AUDIT_MAX_DAYS) {
    throw new AuditRefused('invalid', `Choose at most ${AUDIT_MAX_DAYS} days.`);
  }
}

/** In-memory adapter for the gallery, tests and synthetic screens. */
@Injectable()
export class InMemoryAuditLogApi extends AuditLogApi {
  private readonly all: AuditEvent[] = [];

  seed(events: AuditEvent[]) {
    this.all.push(...events);
    this.all.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }

  override async events(filter: AuditLogFilter, cursor: string | null): Promise<AuditPage> {
    checkAuditRange(filter);
    const start = day(filter.from);
    const end = day(filter.to) + DAY_MS;
    const matching = this.all.filter((event) => {
      const at = Date.parse(event.occurredAt);
      return (
        at >= start &&
        at < end &&
        (!filter.moduleCode || event.moduleCode === filter.moduleCode) &&
        (!filter.actorUserId || event.actor.userId === filter.actorUserId) &&
        (!filter.actions?.length || filter.actions.includes(event.action)) &&
        (!filter.entityType || event.entityType === filter.entityType) &&
        (!filter.entityId || event.entityId === filter.entityId)
      );
    });
    const from = Number(cursor ?? 0);
    const to = from + HISTORY_PAGE_SIZE;
    return {
      items: matching.slice(from, to),
      nextCursor: to < matching.length ? String(to) : null,
    };
  }
}
