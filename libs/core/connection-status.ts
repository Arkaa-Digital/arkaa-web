import { computed, Injectable, InjectionToken, inject, signal } from '@angular/core';

export interface ConnectionSource {
  readonly navigator: { readonly onLine: boolean };
  addEventListener(type: 'online' | 'offline', listener: () => void): void;
}

/** Where online and offline events come from (the browser window by default). */
export const CONNECTION_SOURCE = new InjectionToken<ConnectionSource>('CONNECTION_SOURCE', {
  providedIn: 'root',
  factory: () => window,
});

/** Online state and the count of changes waiting to be sent, shown in the shell top bar. */
@Injectable({ providedIn: 'root' })
export class ConnectionStatus {
  private readonly source = inject(CONNECTION_SOURCE);
  readonly online = signal(this.source.navigator.onLine);
  /** Changes queued while offline; the offline queue sets this. */
  readonly pending = signal(0);
  readonly label = computed(
    () => `${this.online() ? 'Online' : 'Offline'} · ${this.pending()} pending`,
  );

  constructor() {
    this.source.addEventListener('online', () => this.online.set(true));
    this.source.addEventListener('offline', () => this.online.set(false));
  }
}
