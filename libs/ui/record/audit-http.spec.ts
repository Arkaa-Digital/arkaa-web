import { describe, expect, it, vi } from 'vitest';
import {
  type AuditCall,
  HttpAuditLogApi,
  HttpExportAuditApi,
  HttpRecordHistoryApi,
  auditEvent,
  auditPage,
} from './audit-http';
import {
  AUDIT_MAX_DAYS,
  AuditRefused,
  InMemoryAuditLogApi,
  auditDays,
  checkAuditRange,
  defaultAuditRange,
} from './audit-log';
import type { AuditEvent } from './record-history';

const BASE = '/api/';

function sender(...replies: { status: number; body?: unknown }[]) {
  const calls: AuditCall[] = [];
  const send = vi.fn(async (call: AuditCall) => {
    calls.push(call);
    const reply = replies.shift() ?? { status: 200, body: {} };
    return { status: reply.status, body: reply.body ?? null };
  });
  return { send, calls };
}

const served = {
  id: 'e1',
  occurredAt: '2026-12-06T10:15:00Z',
  moduleCode: 'ORG',
  entityType: 'DEPARTMENT',
  entityId: 'd1',
  action: 'UPDATE',
  source: 'SCREEN',
  reason: null,
  actor: { userId: 'u2', displayName: 'Ravi Kumar', type: 'USER' },
  changes: [
    { field: 'name', label: 'Name', masked: false, before: 'Cardiology', after: 'Heart care' },
    { field: 'mobile', label: 'Mobile', masked: true, before: '9876543210', after: '9123456780' },
  ],
};

describe('audit events as served', () => {
  it('keeps the fields and drops any value of a masked change', () => {
    const event = auditEvent(served);
    expect(event).toEqual({
      id: 'e1',
      occurredAt: '2026-12-06T10:15:00Z',
      action: 'UPDATE',
      source: 'SCREEN',
      actor: { userId: 'u2', displayName: 'Ravi Kumar', type: 'USER' },
      changes: [
        { field: 'name', label: 'Name', masked: false, before: 'Cardiology', after: 'Heart care' },
        { field: 'mobile', label: 'Mobile', masked: true },
      ],
      reason: null,
      moduleCode: 'ORG',
      entityType: 'DEPARTMENT',
      entityId: 'd1',
    });
    expect(JSON.stringify(event)).not.toContain('9876543210');
  });

  it('treats a change without a masked flag as masked, and skips unusable rows', () => {
    const page = auditPage({
      items: [
        { ...served, changes: [{ field: 'aadhaar', before: '1234' }, { label: 'no field' }] },
        { id: 'x', occurredAt: '2026-12-06T10:15:00Z', action: 'HACK' },
        { occurredAt: '2026-12-06T10:15:00Z', action: 'VIEW' },
        'junk',
      ],
      nextCursor: 'c2',
    });
    expect(page.nextCursor).toBe('c2');
    expect(page.items).toHaveLength(1);
    expect(page.items[0].changes).toEqual([{ field: 'aadhaar', label: 'aadhaar', masked: true }]);
    expect(auditPage(null)).toEqual({ items: [], nextCursor: null });
  });

  it('defaults an unknown source and leaves out an unknown actor type', () => {
    const event = auditEvent({ ...served, source: 'ELSEWHERE', actor: { type: 'ROBOT' } });
    expect(event?.source).toBe('API');
    expect(event?.actor).toEqual({ userId: null });
  });
});

describe('HttpRecordHistoryApi', () => {
  it('reads one record history with the cursor', async () => {
    const { send, calls } = sender({ status: 200, body: { items: [served], nextCursor: 'n' } });
    const page = await new HttpRecordHistoryApi(send, BASE).history('PATIENT', 'p 1', 'c/1');
    expect(calls[0]).toEqual({
      method: 'GET',
      url: '/api/v1/audit/records/PATIENT/p%201/history?cursor=c%2F1',
    });
    expect(page.items[0]?.id).toBe('e1');
    expect(page.nextCursor).toBe('n');
  });

  it('shows no visible history as empty and refuses without access', async () => {
    const api = new HttpRecordHistoryApi(
      sender({ status: 404 }, { status: 403 }, { status: 500 }).send,
      BASE,
    );
    await expect(api.history('PATIENT', 'p1', null)).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    await expect(api.history('PATIENT', 'p1', null)).rejects.toMatchObject({
      reason: 'not-allowed',
    });
    await expect(api.history('PATIENT', 'p1', null)).rejects.toMatchObject({
      reason: 'unavailable',
    });
  });
});

describe('HttpAuditLogApi', () => {
  it('searches by user and the last 7 days, newest first as served (WEB-037 AC 3)', async () => {
    const { send, calls } = sender({ status: 200, body: { items: [served], nextCursor: null } });
    const range = defaultAuditRange('2026-12-26');
    const page = await new HttpAuditLogApi(send, BASE).events(
      { ...range, actorUserId: 'u2', actions: ['UPDATE', 'DELETE'], moduleCode: 'ORG' },
      'c1',
    );
    expect(calls[0].url).toBe(
      '/api/v1/audit/events?from=2026-12-20&to=2026-12-26&moduleCode=ORG&actorUserId=u2' +
        '&action=UPDATE&action=DELETE&cursor=c1',
    );
    expect(page.items).toHaveLength(1);
  });

  it('refuses a bad range before calling, and maps refusals', async () => {
    const { send } = sender({ status: 400 }, { status: 401 });
    const api = new HttpAuditLogApi(send, BASE);
    await expect(api.events({ from: '2026-01-01', to: '2026-12-31' }, null)).rejects.toMatchObject({
      reason: 'invalid',
    });
    await expect(api.events({ from: '2026-02-30', to: '2026-03-02' }, null)).rejects.toMatchObject({
      reason: 'invalid',
    });
    expect(send).not.toHaveBeenCalled();
    const filter = { from: '2026-12-01', to: '2026-12-02', entityType: 'WARD', entityId: 'w1' };
    await expect(api.events(filter, null)).rejects.toMatchObject({ reason: 'invalid' });
    await expect(api.events(filter, null)).rejects.toMatchObject({ reason: 'not-allowed' });
  });
});

describe('HttpExportAuditApi', () => {
  const registration = {
    screenId: 'patients.list',
    moduleCode: 'PAT',
    entityType: 'PATIENT' as const,
    scope: 'ALL_MATCHING' as const,
    format: 'XLSX' as const,
    filters: { status: 'ACTIVE' },
    expectedRowCount: 1234,
  };

  it('registers the export and returns its id', async () => {
    const { send, calls } = sender({ status: 201, body: { exportId: 'x-1' } });
    await expect(new HttpExportAuditApi(send, BASE).register(registration)).resolves.toEqual({
      exportId: 'x-1',
    });
    expect(calls[0]).toEqual({ method: 'POST', url: '/api/v1/audit/exports', body: registration });
  });

  it('fails without an export id, so nothing is fetched', async () => {
    const api = new HttpExportAuditApi(
      sender({ status: 201, body: {} }, { status: 403 }).send,
      BASE,
    );
    await expect(api.register(registration)).rejects.toMatchObject({ reason: 'unavailable' });
    await expect(api.register(registration)).rejects.toMatchObject({ reason: 'not-allowed' });
  });
});

describe('audit ranges and the in-memory log', () => {
  it('counts days with both ends and checks the range', () => {
    expect(auditDays('2026-12-20', '2026-12-26')).toBe(7);
    expect(defaultAuditRange('2026-03-02')).toEqual({ from: '2026-02-24', to: '2026-03-02' });
    expect(() => checkAuditRange({ from: '2026-01-01', to: '2026-04-02' })).not.toThrow();
    expect(auditDays('2026-01-01', '2026-04-02')).toBe(AUDIT_MAX_DAYS);
    expect(() => checkAuditRange({ from: '2026-01-01', to: '2026-04-03' })).toThrow(AuditRefused);
    expect(() => checkAuditRange({ from: '2026-12-02', to: '2026-12-01' })).toThrow('after');
    expect(() => checkAuditRange({ from: '', to: '2026-12-01' })).toThrow('Choose a from');
    for (const impossible of ['2026-02-30', '2026-13-01', '2026-04-31', '2026-00-10']) {
      expect(() => checkAuditRange({ from: impossible, to: '2026-12-01' })).toThrow(
        'Choose a from',
      );
      expect(() => checkAuditRange({ from: '2026-01-01', to: impossible })).toThrow(
        'Choose a from',
      );
    }
    expect(auditDays('2028-02-29', '2028-02-29')).toBe(1);
  });

  it('filters by user, action, module and record, newest first, 50 per page', async () => {
    const api = new InMemoryAuditLogApi();
    const event = (i: number, overrides: Partial<AuditEvent> = {}): AuditEvent => ({
      id: `e${i}`,
      occurredAt: new Date(Date.UTC(2026, 11, 20, 0, i)).toISOString(),
      action: 'UPDATE',
      source: 'SCREEN',
      actor: { userId: i % 2 ? 'u2' : 'u1', displayName: 'Staff' },
      changes: [],
      moduleCode: 'ORG',
      entityType: 'DEPARTMENT',
      entityId: 'd1',
      ...overrides,
    });
    api.seed(Array.from({ length: 120 }, (_, i) => event(i)));
    api.seed([event(200, { action: 'DELETE', occurredAt: '2026-12-10T00:00:00Z' })]);
    const range = defaultAuditRange('2026-12-26');
    const first = await api.events({ ...range, actorUserId: 'u2' }, null);
    expect(first.items).toHaveLength(50);
    expect(first.items.every((e) => e.actor.userId === 'u2')).toBe(true);
    expect(first.items[0].id).toBe('e119');
    const second = await api.events({ ...range, actorUserId: 'u2' }, first.nextCursor);
    expect(second.items).toHaveLength(10);
    expect(second.nextCursor).toBeNull();
    // Outside the last 7 days.
    expect((await api.events({ ...range, actions: ['DELETE'] }, null)).items).toEqual([]);
    const all = { from: '2026-12-01', to: '2026-12-26' };
    expect(
      (await api.events({ ...all, actions: ['DELETE'] }, null)).items.map((e) => e.id),
    ).toEqual(['e200']);
    expect((await api.events({ ...all, moduleCode: 'PAT' }, null)).items).toEqual([]);
    expect((await api.events({ ...all, entityType: 'WARD' }, null)).items).toEqual([]);
    expect((await api.events({ ...all, entityId: 'd2' }, null)).items).toEqual([]);
  });
});
