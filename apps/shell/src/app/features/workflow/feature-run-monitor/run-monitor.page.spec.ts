import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryRunMonitorApi, RunMonitorApi } from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { RunMonitorStore } from '../data-access';
import { RunMonitor } from './run-monitor.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends RunMonitor {
  readonly state = {
    runs: this.runs,
    selected: this.selected,
    payload: this.payload,
    message: this.message,
  };
  run = {
    filter: (chip: string) => this.filter(chip),
    rows: () => this.source({ text: '' } as never),
    search: (text: string) => this.source({ text } as never),
    open: (id: string) => this.open(id),
    retry: () => this.retry(),
    cancel: () => this.cancel(),
  };
}

async function open() {
  const api = new InMemoryRunMonitorApi();
  const injector = Injector.create({
    providers: [{ provide: RunMonitorApi, useValue: api }, RunMonitorStore],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.runs().length).toBe(5));
  return { api, screen };
}

describe('Run monitor (HUB-S03)', () => {
  it('lists runs newest first in words and filters by chip and search', async () => {
    const { screen } = await open();
    expect((await screen.run.rows()).rows.map((r) => r.id)).toEqual([
      'run-5',
      'run-4',
      'run-3',
      'run-2',
    ]);
    screen.run.filter('TODAY');
    const { rows } = await screen.run.rows();
    expect(rows.map((r) => r.id)).toEqual(['run-5', 'run-4', 'run-3', 'run-2', 'run-1']);
    expect(rows[0]).toMatchObject({
      workflow: 'Bill discount approval',
      step: 'Billing officer approves',
      status: 'Waiting',
    });
    expect(rows.at(-1)).toMatchObject({ step: 'Finished', status: 'Completed' });
    screen.run.filter('FAILED');
    expect((await screen.run.rows()).rows.map((r) => r.id)).toEqual(['run-4', 'run-2']);
    screen.run.filter('FAILED');
    expect((await screen.run.rows()).rows).toHaveLength(5);
    expect(rows[0]?.started).toBe('Today, 10:12');
    expect((await screen.run.search('bill 2041')).rows.map((r) => r.id)).toEqual(['run-5']);
  });

  it('shows the step history with the failure reason', async () => {
    const { screen } = await open();
    await screen.run.open('run-2');
    const steps = screen.state.selected()?.steps ?? [];
    expect(steps.at(-1)?.error).toBe('Archive endpoint did not answer');
  });

  it('BR-HUB-06: the payload view masks patient data', async () => {
    const { screen } = await open();
    await screen.run.open('run-2');
    expect(screen.state.payload()).toContain('"name": "***"');
    expect(screen.state.payload()).not.toContain('Synthetic Patient');
  });

  it('BR-HUB-03: retry keeps the trigger event id and adds no second run', async () => {
    const { screen } = await open();
    await screen.run.open('run-2');
    await screen.run.retry();
    expect(screen.state.selected()?.triggerEventId).toBe('evt-run-2');
    expect(screen.state.selected()?.attempt).toBe(2);
    expect(screen.state.runs().filter((r) => r.triggerEventId === 'evt-run-2')).toHaveLength(1);
    expect(screen.state.message()).toBe('Discharge summary export started again (attempt 2).');
  });

  it('a completed run can be neither retried nor cancelled', async () => {
    const { screen } = await open();
    await screen.run.open('run-1');
    await screen.run.retry();
    expect(screen.state.message()).toBe(
      'Only failed runs can be started again and running runs stopped',
    );
    await screen.run.cancel();
    expect(screen.state.selected()?.status).toBe('COMPLETED');
  });

  it('cancels a running run', async () => {
    const { screen } = await open();
    await screen.run.open('run-3');
    await screen.run.cancel();
    expect(screen.state.selected()?.status).toBe('CANCELLED');
  });
});
