import { Injector, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import { InMemoryRunMonitorApi, RunMonitorApi } from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { RunMonitorStore } from '../data-access';
import { RunMonitor } from './run-monitor.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends RunMonitor {
  readonly state = { runs: this.runs };
  run = {
    filter: (chip: string) => this.filter(chip),
    rows: () => this.source({ text: '' } as never),
    search: (text: string) => this.source({ text } as never),
    open: (id: string) => this.open(id),
  };
}

async function open() {
  const api = new InMemoryRunMonitorApi();
  const router = { navigate: vi.fn(async () => true) };
  const injector = Injector.create({
    providers: [
      { provide: RunMonitorApi, useValue: api },
      RunMonitorStore,
      { provide: Router, useValue: router },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.runs().length).toBe(5));
  return { api, router, screen };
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

  it('opens a run on its own page (DOC-007 08e)', async () => {
    const { router, screen } = await open();
    await screen.run.open('run-2');
    expect(router.navigate).toHaveBeenCalledWith(['/admin/workflow-runs', 'run-2']);
  });
});
