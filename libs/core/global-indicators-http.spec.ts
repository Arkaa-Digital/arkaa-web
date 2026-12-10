import { describe, expect, it } from 'vitest';
import { GlobalIndicatorError } from './global-indicators';
import { HttpGlobalIndicatorApi } from './global-indicators-http';
import type { HttpCall, HttpReply } from './organisation-http';

function fake(replies: Record<string, HttpReply>) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    return replies[`${call.method} ${call.url}`] ?? { status: 200, body: { items: [] } };
  };
  return { calls, send };
}

const BASE = '/api/configuration/v1/global-indicators';

describe('HttpGlobalIndicatorApi (MDM-S01/S02 on CORE-032)', () => {
  it('groups indicators by owner module, follows cursors and filters by the search term', async () => {
    const { calls, send } = fake({
      [`GET ${BASE}?module=PAT`]: {
        status: 200,
        body: { items: [{ code: 'GI-0029', name: 'Title', locked: true }], nextCursor: 'GI-0029' },
      },
      [`GET ${BASE}?module=PAT&cursor=GI-0029`]: {
        status: 200,
        body: { items: [{ code: 'GI-0030', name: 'Preferred Language', locked: true }] },
      },
      [`GET ${BASE}?module=HR`]: {
        status: 200,
        body: { items: [{ code: 'GI-0023', name: 'Leave Type', locked: false }] },
      },
    });
    const api = new HttpGlobalIndicatorApi(send, '/api/', ['PAT', 'HR', 'LAB']);
    expect(await api.listByModule()).toEqual([
      {
        module: 'PAT',
        indicators: [
          { code: 'GI-0029', name: 'Title', module: 'PAT', locked: true },
          { code: 'GI-0030', name: 'Preferred Language', module: 'PAT', locked: true },
        ],
      },
      {
        module: 'HR',
        indicators: [{ code: 'GI-0023', name: 'Leave Type', module: 'HR', locked: false }],
      },
    ]);
    expect(calls).toHaveLength(4);
    expect((await api.listByModule('leave')).map((g) => g.module)).toEqual(['HR']);
  });

  it('opens an indicator with its values in service order, tenant label first', async () => {
    const { send } = fake({
      [`GET ${BASE}/GI-0029/values`]: {
        status: 200,
        body: {
          items: [
            { code: 'MR', value: 'Mr', label: 'Mr.', demoOnly: false },
            { code: 'MRS', value: 'Mrs', label: '', demoOnly: false },
          ],
        },
      },
    });
    const detail = await new HttpGlobalIndicatorApi(send, '/api/', []).get('GI-0029');
    expect(detail.values.map((v) => [v.code, v.display, v.sortOrder, v.locked])).toEqual([
      ['MR', 'Mr.', 1, true],
      ['MRS', 'Mrs', 2, true],
    ]);
  });

  it('relabels with PUT .../label and reads the indicator back', async () => {
    const { calls, send } = fake({
      [`PUT ${BASE}/GI-0029/values/MR/label`]: { status: 204, body: null },
    });
    await new HttpGlobalIndicatorApi(send, '/api/', []).relabel('GI-0029', 'MR', '  Mister ');
    expect(calls[0]).toEqual({
      method: 'PUT',
      url: `${BASE}/GI-0029/values/MR/label`,
      body: { label: 'Mister' },
    });
    expect(calls[1]?.url).toBe(`${BASE}/GI-0029/values`);
  });

  it('maps service errors and refuses changes the service does not allow', async () => {
    const { calls, send } = fake({
      [`PUT ${BASE}/GI-0029/values/XX/label`]: { status: 404, body: {} },
      [`GET ${BASE}/GI-9999/values`]: { status: 500, body: {} },
    });
    const api = new HttpGlobalIndicatorApi(send, '/api/', []);
    await expect(api.relabel('GI-0029', 'XX', 'X')).rejects.toEqual(
      new GlobalIndicatorError('not-found'),
    );
    await expect(api.relabel('GI-0029', 'MR', ' ')).rejects.toEqual(
      new GlobalIndicatorError('empty-display'),
    );
    await expect(api.get('GI-9999')).rejects.toThrow('answered 500');
    const count = calls.length;
    await expect(api.addValue()).rejects.toEqual(new GlobalIndicatorError('locked-value'));
    await expect(api.reorder()).rejects.toEqual(new GlobalIndicatorError('locked-value'));
    await expect(api.deactivate()).rejects.toEqual(new GlobalIndicatorError('locked-value'));
    expect(calls).toHaveLength(count);
  });
});
