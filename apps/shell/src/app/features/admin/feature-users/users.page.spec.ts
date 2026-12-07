import { Injector, runInInjectionContext, signal } from '@angular/core';
import { InMemoryUserApi, ShellSession, UserApi } from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { UsersStore } from '../data-access';
import { Users } from './users.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends Users {
  readonly state = { rows: this.rows, text: this.text, message: this.message };
  run = { load: () => this.load() };
}

function screen() {
  const session = { facilities: { available: signal([]) } } as unknown as ShellSession;
  const injector = Injector.create({
    providers: [
      { provide: UserApi, useValue: new InMemoryUserApi() },
      { provide: ShellSession, useValue: session },
      UsersStore,
    ],
  });
  return runInInjectionContext(injector, () => new Screen());
}

describe('IAM-S01 users screen on the users store', () => {
  it('lists users from the store and filters by text', async () => {
    const s = screen();
    await vi.waitFor(() => expect(s.state.rows().length).toBeGreaterThan(1));
    s.state.text.set('nurse');
    await s.run.load();
    expect(s.state.rows().map((r) => r.user.login)).toEqual(['nurse.one']);
  });
});
