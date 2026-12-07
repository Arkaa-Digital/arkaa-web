import { describe, expect, it } from 'vitest';
import { InMemoryRunMonitorApi, maskPayload, RunMonitorError } from './run-monitor';

async function rejects(action: Promise<unknown>, code: string) {
  const error = await action.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(RunMonitorError);
  expect((error as RunMonitorError).code).toBe(code);
}

describe('InMemoryRunMonitorApi (HUB-S03)', () => {
  it('lists synthetic runs filtered by status, newest first', async () => {
    const api = new InMemoryRunMonitorApi();
    const all = await api.runs();
    expect(all.length).toBeGreaterThan(2);
    expect([...all].sort((a, b) => b.startedAt.localeCompare(a.startedAt))).toEqual(all);
    const failed = await api.runs({ status: 'FAILED' });
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.every((r) => r.status === 'FAILED')).toBe(true);
  });

  it('shows the step history of a run', async () => {
    const api = new InMemoryRunMonitorApi();
    const [failed] = await api.runs({ status: 'FAILED' });
    const run = await api.run(failed!.id);
    expect(run.steps.length).toBeGreaterThan(0);
    expect(run.steps.some((s) => s.status === 'FAILED')).toBe(true);
    await rejects(api.run('missing'), 'not-found');
  });

  it('BR-HUB-03: a retry keeps the trigger event id and adds no second run', async () => {
    const api = new InMemoryRunMonitorApi();
    const [failed] = await api.runs({ status: 'FAILED' });
    const before = (await api.runs()).length;
    const retried = await api.retry(failed!.id);
    expect(retried.id).toBe(failed!.id);
    expect(retried.triggerEventId).toBe(failed!.triggerEventId);
    expect(retried.status).toBe('RUNNING');
    expect(retried.attempt).toBe(failed!.attempt + 1);
    expect((await api.runs()).length).toBe(before);
    expect(
      (await api.runs()).filter((r) => r.triggerEventId === failed!.triggerEventId),
    ).toHaveLength(1);
  });

  it('retries only failed runs and cancels only running runs', async () => {
    const api = new InMemoryRunMonitorApi();
    const [done] = await api.runs({ status: 'COMPLETED' });
    const [running] = await api.runs({ status: 'RUNNING' });
    await rejects(api.retry(done!.id), 'not-allowed');
    await rejects(api.retry(running!.id), 'not-allowed');
    await rejects(api.cancel(done!.id), 'not-allowed');
    expect((await api.cancel(running!.id)).status).toBe('CANCELLED');
    await rejects(api.cancel(running!.id), 'not-allowed');
  });

  it('returns copies so callers cannot change the store', async () => {
    const api = new InMemoryRunMonitorApi();
    const [first] = await api.runs();
    first!.status = 'CANCELLED';
    expect((await api.run(first!.id)).status).not.toBe('CANCELLED');
  });
});

describe('maskPayload (BR-HUB-06)', () => {
  it('masks fields marked as patient data, nested included, and leaves others', () => {
    const payload = {
      orderId: 'ORD-1',
      patient: { name: 'Synthetic Name', uhid: 'UH-1' },
      total: 10,
    };
    expect(maskPayload(payload, ['patient.name', 'patient.uhid'])).toEqual({
      orderId: 'ORD-1',
      patient: { name: '***', uhid: '***' },
      total: 10,
    });
    expect(payload.patient.name).toBe('Synthetic Name');
  });

  it('follows and replaces only own properties, never inherited ones', () => {
    const masked = maskPayload({ a: 1 }, [
      '__proto__.polluted',
      'constructor.prototype.x',
      'toString',
    ]);
    expect(masked).toEqual({ a: 1 });
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect(Object.prototype).not.toHaveProperty('x');
    expect(typeof ({} as { toString: unknown }).toString).toBe('function');
    expect(Object.hasOwn(masked, 'toString')).toBe(false);
  });

  it('ignores marked paths that are absent', () => {
    expect(maskPayload({ a: 1 }, ['patient.name', 'a.b'])).toEqual({ a: 1 });
  });
});
