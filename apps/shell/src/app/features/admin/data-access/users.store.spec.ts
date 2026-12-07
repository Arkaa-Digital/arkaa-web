import { Injector, runInInjectionContext } from '@angular/core';
import { InMemoryUserApi, UserApi } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { UsersStore } from './users.store';

const MAIN = '0190a000-0000-7000-8000-000000000001';

/** Synthetic data only. */
function store() {
  const api = new InMemoryUserApi();
  const injector = Injector.create({
    providers: [{ provide: UserApi, useValue: api }, UsersStore],
  });
  return { api, store: runInInjectionContext(injector, () => injector.get(UsersStore)) };
}

describe('UsersStore', () => {
  it('keeps the users matching the query', async () => {
    const { store: s } = store();
    await s.search({ text: 'nurse' });
    expect(s.entities().map((u) => u.login)).toEqual(['nurse.one']);
    expect(s.query()).toEqual({ text: 'nurse' });
  });

  it('refreshes the list with the same query after an invite', async () => {
    const { store: s } = store();
    await s.search({ text: 'new.doctor' });
    expect(s.entities()).toEqual([]);
    const user = await s.invite({
      name: 'New Doctor',
      email: 'new.doctor@example.test',
      facilityId: MAIN,
      role: 'doctor',
    });
    expect(s.entities().map((u) => u.id)).toEqual([user.id]);
  });

  it('shows the new status after disable and enable', async () => {
    const { store: s } = store();
    await s.search({ text: 'nurse' });
    const [nurse] = s.entities();
    await s.disable(nurse!.id);
    expect(s.entityMap()[nurse!.id]?.status).toBe('DISABLED');
    await s.enable(nurse!.id);
    expect(s.entityMap()[nurse!.id]?.status).not.toBe('DISABLED');
  });
});
