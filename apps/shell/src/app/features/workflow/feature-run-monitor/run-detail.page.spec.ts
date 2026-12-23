import { Injector, runInInjectionContext } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { InMemoryRunMonitorApi, RunMonitorApi } from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { RunMonitorStore } from '../data-access';
import { RunDetailPage } from './run-detail.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends RunDetailPage {
  readonly state = {
    run: this.run,
    notice: this.notice,
    facts: this.facts,
    crumbs: this.crumbs,
    message: this.message,
    rows: () => this.source(),
    runs: this.store.entities,
  };
  readonly do = { retry: () => this.retry(), cancel: () => this.cancel() };
}

async function open(id: string) {
  const injector = Injector.create({
    providers: [
      { provide: RunMonitorApi, useValue: new InMemoryRunMonitorApi() },
      RunMonitorStore,
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id }) } } },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.run() ?? screen.state.message()).toBeTruthy());
  return screen;
}

describe('Run detail (HUB-S03, DOC-007 08e)', () => {
  it('says where a failed run stopped and lists its steps in words', async () => {
    const screen = await open('run-4');
    expect(screen.state.notice()?.title).toBe('Stopped at "Check duplicates"');
    const { rows } = await screen.state.rows();
    expect(rows.map((r) => [r.step, r.result, r.by])).toContainEqual([
      'Check duplicates',
      'Failed',
      'System',
    ]);
    expect(screen.state.crumbs().map((c) => c.label)).toEqual([
      'Administration',
      'Workflows',
      'Runs',
      'Synthetic Patient B',
    ]);
  });

  it('BR-HUB-06: received data is masked and shows no internal codes', async () => {
    const screen = await open('run-4');
    const text = JSON.stringify(screen.state.facts());
    expect(text).not.toContain('Synthetic Patient');
    expect(text).not.toMatch(/run-4|evt-/);
  });

  it('BR-HUB-03: retry starts the same run again', async () => {
    const screen = await open('run-2');
    await screen.do.retry();
    expect(screen.state.run()?.attempt).toBe(2);
    expect(screen.state.message()).toBe('Discharge summary export started again (attempt 2).');
  });

  it('BR-HUB-03: retry keeps the trigger event and adds no second run', async () => {
    const screen = await open('run-2');
    await screen.do.retry();
    expect(screen.state.run()?.triggerEventId).toBe('evt-run-2');
    expect(screen.state.runs().filter((r) => r.triggerEventId === 'evt-run-2')).toHaveLength(1);
  });

  it('cancels a running run', async () => {
    const screen = await open('run-3');
    await screen.do.cancel();
    expect(screen.state.run()?.status).toBe('CANCELLED');
    expect(screen.state.notice()).toBeNull();
  });

  it('a completed run can be neither retried nor cancelled', async () => {
    const screen = await open('run-1');
    expect(screen.state.notice()).toBeNull();
    await screen.do.cancel();
    expect(screen.state.run()?.status).toBe('COMPLETED');
    expect(screen.state.message()).toBe(
      'Only failed runs can be started again and running runs stopped',
    );
  });

  it('an unknown run says so', async () => {
    const screen = await open('nope');
    expect(screen.state.message()).toBe('This run could not be found');
  });
});
