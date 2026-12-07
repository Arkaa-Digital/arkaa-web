import { Injector } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { CONNECTION_SOURCE, ConnectionStatus } from './connection-status';

function create(source: ReturnType<typeof fakeWindow>): ConnectionStatus {
  return Injector.create({
    providers: [{ provide: CONNECTION_SOURCE, useValue: source }, { provide: ConnectionStatus }],
  }).get(ConnectionStatus);
}

function fakeWindow(online: boolean) {
  const listeners = new Map<string, () => void>();
  return {
    navigator: { onLine: online },
    addEventListener: (type: string, fn: () => void) => void listeners.set(type, fn),
    fire: (type: 'online' | 'offline') => listeners.get(type)?.(),
  };
}

describe('ConnectionStatus (top bar online and pending indicator)', () => {
  it('starts from the browser state and follows online and offline events', () => {
    const win = fakeWindow(true);
    const status = create(win);
    expect(status.online()).toBe(true);
    expect(status.label()).toBe('Online · 0 pending');
    win.fire('offline');
    expect(status.online()).toBe(false);
    expect(status.label()).toBe('Offline · 0 pending');
    win.fire('online');
    expect(status.online()).toBe(true);
  });

  it('counts changes waiting to be sent', () => {
    const status = create(fakeWindow(false));
    status.pending.set(3);
    expect(status.label()).toBe('Offline · 3 pending');
  });
});
