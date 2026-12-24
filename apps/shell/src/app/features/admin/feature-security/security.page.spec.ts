import { Injector, runInInjectionContext, signal } from '@angular/core';
import { IdentitySettingsApi, InMemoryIdentitySettingsApi, ShellSession } from '@arkaa/core';
import { Toasts } from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import { changeText, IDENTITY_MANAGE, SecuritySettings } from './security.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends SecuritySettings {
  readonly state = {
    draft: this.draft,
    stored: this.stored,
    errors: this.errors,
    dirty: this.dirty,
    canManage: this.canManage,
    enabledProviders: this.enabledProviders,
  };
  run = {
    set: this.set.bind(this),
    save: () => this.save(),
    cancel: () => this.cancel(),
  };
}

async function setup(permissions: string[] = ['ADMIN.IDENTITY.READ', IDENTITY_MANAGE]) {
  const api = new InMemoryIdentitySettingsApi();
  api.user = 'Ravi Kumar';
  const toasts = { show: vi.fn() };
  const injector = Injector.create({
    providers: [
      { provide: IdentitySettingsApi, useValue: api },
      { provide: ShellSession, useValue: { permissions: signal(permissions) } },
      { provide: Toasts, useValue: toasts },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.draft()).not.toBeNull());
  return { screen, api, toasts };
}

describe('SecuritySettings (DOC-007 09)', () => {
  it('shows the stored values with who changed them', async () => {
    const { screen } = await setup();
    expect(screen.state.draft()).toMatchObject({
      ssoEnabled: true,
      passwordSignIn: true,
      passwordMinLength: 12,
    });
    expect(changeText(screen.state.stored()!.changes.ssoEnabled)).toBe(
      'Changed by Asha Sharma, 10 Dec 2026 16:02',
    );
    expect(changeText(undefined)).toBe('Default value');
  });

  it('shows the password policy read-only even with the manage permission', async () => {
    const { screen, api } = await setup();
    const save = vi.spyOn(api, 'save');
    screen.run.set('passwordMinLength', 14);
    screen.run.set('lockAfterFailedAttempts', 10);
    screen.run.set('passwordMaxAgeDays', 60);
    expect(screen.state.dirty()).toBe(false);
    await screen.run.save();
    expect(save).not.toHaveBeenCalled();
    expect((await api.get()).settings.passwordMinLength).toBe(12);
  });

  it('never sends a changed password policy with a sign-in change', async () => {
    const { screen, api } = await setup();
    screen.run.set('passwordMinLength', 20);
    screen.run.set('ssoEnabled', false);
    await screen.run.save();
    const stored = (await api.get()).settings;
    expect(stored.ssoEnabled).toBe(false);
    expect(stored.passwordMinLength).toBe(12);
  });

  it('keeps one way to sign in and needs an enabled provider for single sign-on', async () => {
    const { screen, api } = await setup();
    screen.run.set('ssoEnabled', false);
    screen.run.set('passwordSignIn', false);
    await screen.run.save();
    expect(screen.state.errors().passwordSignIn).toMatch(/without a working way to sign in/);
    screen.run.cancel();
    screen.state.enabledProviders.set(0);
    screen.run.set('passwordSignIn', false);
    await screen.run.save();
    expect(screen.state.errors().ssoEnabled).toBe('Enable a tested provider below first');
    expect((await api.get()).settings.passwordSignIn).toBe(true);
  });

  it('shows a refusal of the service under the switch it concerns', async () => {
    const { screen, api } = await setup();
    screen.state.enabledProviders.set(1);
    api.enabledProviders = () => 0;
    screen.run.set('passwordSignIn', false);
    await screen.run.save();
    expect(screen.state.errors().ssoEnabled).toBe('Enable a tested provider below first');
  });

  it('is read-only without the manage permission', async () => {
    const { screen, api } = await setup(['ADMIN.IDENTITY.READ']);
    const save = vi.spyOn(api, 'save');
    expect(screen.state.canManage()).toBe(false);
    screen.run.set('ssoEnabled', false);
    await screen.run.save();
    expect(screen.state.dirty()).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('cancel returns to the stored values', async () => {
    const { screen } = await setup();
    screen.run.set('ssoEnabled', false);
    screen.run.cancel();
    expect(screen.state.draft()!.ssoEnabled).toBe(true);
  });
});
