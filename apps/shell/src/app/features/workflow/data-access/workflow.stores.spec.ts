import { Injector, runInInjectionContext } from '@angular/core';
import {
  InMemoryRunMonitorApi,
  InMemoryTaskInboxApi,
  RunMonitorApi,
  TaskInboxApi,
} from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { RunMonitorStore } from './run-monitor.store';
import { TaskInboxStore } from './task-inbox.store';

/** Synthetic data only. */
function inject<T>(token: { new (...a: never[]): T }, providers: unknown[]) {
  const injector = Injector.create({ providers: providers as never });
  return runInInjectionContext(injector, () => injector.get(token));
}

describe('RunMonitorStore', () => {
  const store = () =>
    inject(RunMonitorStore, [
      { provide: RunMonitorApi, useValue: new InMemoryRunMonitorApi() },
      RunMonitorStore,
    ]);

  it('offers cancel only when the service can cancel', () => {
    expect(store().canCancel()).toBe(true);
    class NoCancel extends InMemoryRunMonitorApi {
      override readonly canCancel = false;
    }
    const live = inject(RunMonitorStore, [
      { provide: RunMonitorApi, useValue: new NoCancel() },
      RunMonitorStore,
    ]);
    expect(live.canCancel()).toBe(false);
  });

  it('keeps the status filter in the store and reloads with it', async () => {
    const s = store();
    await s.load();
    expect(s.entities().map((r) => r.id)).toEqual(['run-5', 'run-4', 'run-3', 'run-2', 'run-1']);
    await s.filter('FAILED');
    expect(s.status()).toBe('FAILED');
    expect(s.ids()).toEqual(['run-4', 'run-2']);
  });

  it('holds the opened run and refreshes the list after a retry', async () => {
    const s = store();
    await s.load();
    await s.open('run-2');
    expect(s.selected()?.id).toBe('run-2');
    const retried = await s.retry('run-2');
    expect(s.selected()).toEqual(retried);
    expect(s.entityMap()['run-2']?.status).toBe(retried.status);
  });
});

describe('TaskInboxStore', () => {
  it('loads my tasks in due order and reloads after an action', async () => {
    const actor = { userId: 'user-1', roles: ['nurse'] };
    const api = new InMemoryTaskInboxApi();
    const s = inject(TaskInboxStore, [{ provide: TaskInboxApi, useValue: api }, TaskInboxStore]);
    await s.load(actor);
    const before = s.ids().length;
    expect(s.entities().map((t) => t.id)).toEqual((await api.myTasks(actor)).map((t) => t.id));
    const first = s.entities()[0];
    if (!first) throw new Error('seed has tasks');
    const doneBefore = s.done().length;
    await s.act(first.id, 'COMPLETE', actor);
    expect(s.ids().length).toBe(before - 1);
    expect(s.done().length).toBe(doneBefore + 1);
    expect(s.done()[0]?.id).toBe(first.id);
  });
});
