import { describe, expect, it } from 'vitest';
import {
  type AuditEvent,
  HISTORY_PAGE_SIZE,
  InMemoryRecordHistoryApi,
  dateTime,
  historyEntries,
  recordFooter,
} from './record-history';

const IST = 'Asia/Kolkata';

const event = (overrides: Partial<AuditEvent>): AuditEvent => ({
  id: 'e',
  occurredAt: '2026-12-05T04:00:00Z',
  action: 'UPDATE',
  source: 'SCREEN',
  actor: { userId: 'u1', displayName: 'Asha Rao', type: 'USER' },
  changes: [],
  ...overrides,
});

describe('historyEntries', () => {
  it('shows a renamed department as Created by A and Changed by B with Name old -> new (WEB-037 AC 1)', () => {
    const entries = historyEntries(
      [
        event({
          id: 'e2',
          occurredAt: '2026-12-06T10:15:00Z',
          actor: { displayName: 'Ravi Kumar', type: 'USER' },
          changes: [
            {
              field: 'name',
              label: 'Name',
              masked: false,
              before: 'Cardiology',
              after: 'Heart care',
            },
          ],
        }),
        event({
          id: 'e1',
          action: 'CREATE',
          changes: [{ field: 'name', label: 'Name', masked: false, after: 'Cardiology' }],
        }),
      ],
      IST,
    );
    expect(entries).toEqual([
      {
        id: 'e2',
        when: '06-12-2026 15:45',
        who: 'Ravi Kumar',
        action: 'Changed',
        changes: ['Name: Cardiology -> Heart care'],
        source: null,
        reason: null,
      },
      {
        id: 'e1',
        when: '05-12-2026 09:30',
        who: 'Asha Rao',
        action: 'Created',
        changes: [],
        source: null,
        reason: null,
      },
    ]);
  });

  it('shows a sensitive field only as changed, without values (WEB-037 AC 2)', () => {
    const [entry] = historyEntries(
      [event({ changes: [{ field: 'mobile', label: 'Mobile', masked: true }] })],
      IST,
    );
    expect(entry.changes).toEqual(['Mobile changed']);
    expect(JSON.stringify(entry)).not.toMatch(/\d{10}/);
  });

  it('names deactivation and reactivation, and empty values', () => {
    const entries = historyEntries(
      [
        event({
          id: 'a',
          changes: [
            { field: 'active', label: 'Active', masked: false, before: 'true', after: 'false' },
          ],
        }),
        event({
          id: 'b',
          changes: [
            {
              field: 'status',
              label: 'Status',
              masked: false,
              before: 'INACTIVE',
              after: 'ACTIVE',
            },
          ],
        }),
        event({
          id: 'c',
          changes: [
            {
              field: 'status',
              label: 'Status',
              masked: false,
              before: 'DRAFT',
              after: 'PUBLISHED',
            },
          ],
        }),
        event({ id: 'd', changes: [{ field: 'code', label: 'Code', masked: false, after: 'X1' }] }),
      ],
      IST,
    );
    expect(entries.map((e) => e.action)).toEqual([
      'Deactivated',
      'Reactivated',
      'Changed',
      'Changed',
    ]);
    expect(entries[3].changes).toEqual(['Code: (empty) -> X1']);
  });

  it('labels imports and the system, and keeps the reason', () => {
    const entries = historyEntries(
      [
        event({ id: 'i', action: 'CREATE', source: 'IMPORT' }),
        event({
          id: 's',
          source: 'SYSTEM',
          actor: { type: 'SYSTEM' },
          reason: ' Facility renamed ',
        }),
        event({ id: 'p', action: 'PRINT', actor: { userId: 'u2' } }),
      ],
      IST,
    );
    expect(entries.map((e) => [e.who, e.action, e.source, e.reason])).toEqual([
      ['Asha Rao', 'Created', 'Import', null],
      ['System', 'Changed', 'System', 'Facility renamed'],
      ['Staff member', 'Printed', null, null],
    ]);
  });

  it('leaves views, sign-ins and emergency access out', () => {
    const actions = ['VIEW', 'LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'BREAK_GLASS'] as const;
    expect(
      historyEntries(
        actions.map((action) => event({ action })),
        IST,
      ),
    ).toEqual([]);
    const kept = historyEntries(
      (['DELETE', 'EXPORT', 'SIGN'] as const).map((action) => event({ action })),
      IST,
    );
    expect(kept.map((e) => e.action)).toEqual(['Deleted', 'Exported', 'Signed']);
  });
});

describe('dateTime and recordFooter', () => {
  it('writes DD-MM-YYYY HH:mm in the facility time zone', () => {
    expect(dateTime('2026-12-31T20:00:00Z', IST)).toBe('01-01-2027 01:30');
    expect(dateTime('2026-12-31T20:00:00Z', 'UTC')).toBe('31-12-2026 20:00');
    expect(dateTime('not a date', IST)).toBe('');
  });

  it('shows Created by and, once changed, Last changed by', () => {
    expect(recordFooter({ createdBy: 'Asha Rao', createdAt: '2026-12-05T04:00:00Z' }, IST)).toBe(
      'Created by Asha Rao on 05-12-2026 09:30',
    );
    expect(
      recordFooter(
        {
          createdBy: '',
          createdAt: '2026-12-05T04:00:00Z',
          changedBy: 'Ravi Kumar',
          changedAt: '2026-12-06T10:15:00Z',
        },
        IST,
      ),
    ).toBe(
      'Created by Staff member on 05-12-2026 09:30 · Last changed by Ravi Kumar on 06-12-2026 15:45',
    );
  });
});

describe('InMemoryRecordHistoryApi', () => {
  it('serves one record newest first in pages of 50', async () => {
    const api = new InMemoryRecordHistoryApi();
    const events = Array.from({ length: 60 }, (_, i) =>
      event({ id: `e${i}`, occurredAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }),
    );
    api.seed('Department', 'd1', events.slice(0, 30));
    api.seed('Department', 'd1', events.slice(30));
    api.seed('Department', 'd2', [event({ id: 'other' })]);
    const first = await api.history('Department', 'd1', null);
    expect(first.items).toHaveLength(HISTORY_PAGE_SIZE);
    expect(first.items[0].id).toBe('e59');
    const second = await api.history('Department', 'd1', first.nextCursor);
    expect(second.items.map((e) => e.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => `e${9 - i}`),
    );
    expect(second.nextCursor).toBeNull();
    expect((await api.history('Department', 'none', null)).items).toEqual([]);
  });
});
