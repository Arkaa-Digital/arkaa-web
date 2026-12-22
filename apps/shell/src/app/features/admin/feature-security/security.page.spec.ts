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
      providerName: 'City Care staff account',
      passwordMinLength: 12,
    });
    expect(changeText(screen.state.stored()!.changes.ssoEnabled)).toBe(
      'Changed by Asha Sharma, 10 Dec 2026 16:02',
    );
    expect(changeText(undefined)).toBe('Default value');
  });

  it('saves a stricter password policy and confirms in plain words', async () => {
    const { screen, api, toasts } = await setup();
    screen.run.set('passwordMinLength', 14);
    expect(screen.state.dirty()).toBe(true);
    await screen.run.save();
    expect((await api.get()).settings.passwordMinLength).toBe(14);
    expect(screen.state.dirty()).toBe(false);
    expect(toasts.show).toHaveBeenCalledWith('success', 'Security settings saved');
  });

  it('refuses a weaker policy without sending it', async () => {
    const { screen, api } = await setup();
    const save = vi.spyOn(api, 'save');
    screen.run.set('lockAfterFailedAttempts', 10);
    await screen.run.save();
    expect(save).not.toHaveBeenCalled();
    expect(screen.state.errors().lockAfterFailedAttempts).toBe('Enter a whole number from 3 to 5');
  });

  it('keeps single sign-on as stored and shows the error when the address does not answer', async () => {
    const { screen, api } = await setup();
    screen.run.set('signInAddress', 'https://login.down.invalid');
    await screen.run.save();
    expect(screen.state.errors().signInAddress).toMatch(/did not answer/);
    expect((await api.get()).settings.signInAddress).toBe('https://login.citycare.example');
  });

  it('needs a name and address before single sign-on is switched on', async () => {
    const { screen } = await setup();
    screen.run.set('ssoEnabled', false);
    await screen.run.save();
    screen.run.set('ssoEnabled', true);
    screen.run.set('providerName', '');
    await screen.run.save();
    expect(screen.state.errors().providerName).toBe('Enter the name staff will see');
  });

  it('is read-only without the manage permission', async () => {
    const { screen, api } = await setup(['ADMIN.IDENTITY.READ']);
    const save = vi.spyOn(api, 'save');
    expect(screen.state.canManage()).toBe(false);
    screen.run.set('passwordMinLength', 20);
    await screen.run.save();
    expect(screen.state.dirty()).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('cancel returns to the stored values', async () => {
    const { screen } = await setup();
    screen.run.set('passwordMaxAgeDays', 60);
    screen.run.cancel();
    expect(screen.state.draft()!.passwordMaxAgeDays).toBe(90);
  });
});
