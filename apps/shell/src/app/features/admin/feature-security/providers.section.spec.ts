import { Injector, runInInjectionContext } from '@angular/core';
import {
  type IdentityProvider,
  IdentityProviderError,
  IdentityProvidersApi,
  InMemoryIdentityProvidersApi,
} from '@arkaa/core';
import { Toasts } from '@arkaa/ui';
import { describe, expect, it, vi } from 'vitest';
import { IdentityProviders } from './providers.section';
import { PROVIDER_ACTIONS, providerColumns, providerDetail, providerRows } from './providers-view';

/** Exposes the section's protected state and actions to the test; synthetic data only. */
class Section extends IdentityProviders {
  readonly state = {
    providers: this.providers,
    editing: this.editing,
    deleting: this.deleting,
    drawerOpen: this.drawerOpen,
    confirming: this.confirming,
    result: this.result,
    form: this.form,
    drawerTitle: this.drawerTitle,
  };
  run = {
    add: () => this.add(),
    act: (action: string, provider: IdentityProvider) => this.act(action, provider),
    toggle: (provider: IdentityProvider, on: boolean) => this.toggle(provider, on),
    save: () => this.save(),
    saveAndTest: () => this.saveAndTest(),
    forgetSecret: () => this.forgetSecret(),
    busy: this.busy,
    remove: () => this.remove(),
    source: () => this.source(),
  };
}

async function setup(
  canManage = true,
  api: IdentityProvidersApi = new InMemoryIdentityProvidersApi(),
) {
  const toasts = { show: vi.fn() };
  const injector = Injector.create({
    providers: [
      { provide: IdentityProvidersApi, useValue: api },
      { provide: Toasts, useValue: toasts },
    ],
  });
  const section = runInInjectionContext(injector, () => new Section());
  // Signal inputs are read-only from outside; set the value the template would bind.
  (section as unknown as { canManage: () => boolean }).canManage = () => canManage;
  const counts: number[] = [];
  section.enabledCount.subscribe((count) => counts.push(count));
  await vi.waitFor(() => expect(section.state.providers().length).toBeGreaterThan(0));
  return { section, api, toasts, counts };
}

const byName = (section: Section, name: string) =>
  section.state.providers().find((p) => p.displayName === name)!;

describe('IdentityProviders (DOC-007 09b-09e)', () => {
  it('lists providers with their test state and never a secret', async () => {
    const { section } = await setup();
    const { rows } = await section.run.source();
    expect(rows.map((r) => [r.name, r.detail, r.test, r.testNote, r.enabled])).toEqual([
      [
        'City Care staff account',
        'OpenID Connect · login.citycare.example · secret stored',
        'Test passed',
        '',
        true,
      ],
      [
        'Partner clinics',
        'SAML · idp.partners.example/metadata',
        'Not tested',
        'Test before enabling',
        false,
      ],
    ]);
  });

  it('adds a provider disabled, tests it in the drawer and then allows enabling it', async () => {
    const { section, toasts, counts } = await setup();
    section.run.add();
    expect(section.state.drawerTitle()).toBe('Add provider');
    section.state.form.setValue({
      type: 'OIDC',
      displayName: 'Lab partners',
      issuer: 'https://login.lab.example',
      clientId: 'arkaa',
      clientSecret: 'typed-secret',
      allowedDomains: 'lab.example',
      autoCreateUsers: false,
    });
    await section.run.saveAndTest();
    expect(section.state.result()).toMatchObject({ passed: true });
    expect(section.state.form.getRawValue().clientSecret).toBe('');
    const added = byName(section, 'Lab partners');
    expect(added).toMatchObject({ tested: true, enabled: false });
    await section.run.toggle(added, true);
    expect(byName(section, 'Lab partners').enabled).toBe(true);
    expect(toasts.show).toHaveBeenCalledWith('success', 'Lab partners enabled');
    expect(counts.at(-1)).toBe(2);
  });

  it('shows a failed test in the drawer and keeps the switch off', async () => {
    const { section } = await setup();
    section.run.act('edit', byName(section, 'Partner clinics'));
    section.state.form.patchValue({ issuer: 'https://idp.down.invalid/metadata' });
    section.state.form.markAsDirty();
    await section.run.saveAndTest();
    expect(section.state.result()).toMatchObject({ passed: false });
    expect(section.state.result()!.message).toMatch(/did not answer over HTTPS/);
    const columns = providerColumns(true);
    const row = providerRows([byName(section, 'Partner clinics')])[0]!;
    expect(columns[3]!.toggle!.disabled!(row)).toBe(true);
    expect(columns[3]!.toggle!.label(row)).toBe('Enable Partner clinics');
  });

  it('shows plain errors on the form and sends nothing while details are missing', async () => {
    const { section, api } = await setup();
    const add = vi.spyOn(api, 'add');
    section.run.add();
    expect(await section.run.save()).toBeNull();
    expect(section.state.form.controls.displayName.errors).toEqual({
      invalid: 'Enter the name staff will see',
    });
    expect(section.state.form.controls.clientSecret.errors).toEqual({
      invalid: 'Enter the client secret',
    });
    expect(add).not.toHaveBeenCalled();
  });

  it('tests from the row menu and deletes after confirmation', async () => {
    const { section, toasts } = await setup();
    const partners = byName(section, 'Partner clinics');
    section.run.act('test', partners);
    await vi.waitFor(() => expect(byName(section, 'Partner clinics').tested).toBe(true));
    expect(toasts.show).toHaveBeenCalledWith('success', 'Partner clinics: test passed');
    section.run.act('delete', partners);
    expect(section.state.confirming()).toBe(true);
    await section.run.remove();
    expect(section.state.providers().map((p) => p.displayName)).toEqual([
      'City Care staff account',
    ]);
  });

  it('shows a refusal as a message and keeps the list as stored', async () => {
    const api = Object.assign(new InMemoryIdentityProvidersApi(), {
      switches: { passwordSignIn: () => false, ssoEnabled: () => true },
    });
    const { section, toasts } = await setup(true, api);
    await section.run.toggle(byName(section, 'City Care staff account'), false);
    expect(toasts.show).toHaveBeenCalledWith(
      'error',
      expect.stringMatching(/without a working way to sign in/),
    );
    expect(byName(section, 'City Care staff account').enabled).toBe(true);
    vi.spyOn(api, 'test').mockRejectedValueOnce(new Error('network'));
    section.run.act('test', byName(section, 'Partner clinics'));
    await vi.waitFor(() =>
      expect(toasts.show).toHaveBeenCalledWith(
        'error',
        expect.stringMatching(/Nothing was changed/),
      ),
    );
  });

  it('stays busy until the list is reloaded, so a second flip sends nothing', async () => {
    const { section, api } = await setup();
    const enable = vi.spyOn(api, 'enable');
    const stored = await api.list();
    let release: () => void = () => undefined;
    const list = vi
      .spyOn(api, 'list')
      .mockImplementationOnce(() => new Promise((done) => (release = () => done(stored))));
    const first = section.run.toggle(byName(section, 'City Care staff account'), false);
    await vi.waitFor(() => expect(list).toHaveBeenCalled());
    expect(section.run.busy()).toBe(true);
    await section.run.toggle(byName(section, 'City Care staff account'), true);
    expect(enable).not.toHaveBeenCalled();
    release();
    await first;
    expect(section.run.busy()).toBe(false);
  });

  it('sends one change at a time and forgets a typed secret when the drawer closes', async () => {
    const { section, api } = await setup();
    const disable = vi.spyOn(api, 'disable');
    section.run.busy.set(true);
    await section.run.toggle(byName(section, 'City Care staff account'), false);
    expect(disable).not.toHaveBeenCalled();
    section.run.busy.set(false);
    section.run.add();
    section.state.form.controls.clientSecret.setValue('typed-secret');
    section.run.forgetSecret();
    expect(section.state.form.getRawValue().clientSecret).toBe('');
  });

  it('is read-only without the manage permission', async () => {
    const { section, api } = await setup(false);
    const enable = vi.spyOn(api, 'enable');
    section.run.add();
    section.run.act('delete', byName(section, 'Partner clinics'));
    await section.run.toggle(byName(section, 'Partner clinics'), true);
    expect(section.state.drawerOpen()).toBe(false);
    expect(section.state.confirming()).toBe(false);
    expect(enable).not.toHaveBeenCalled();
    expect(await section.run.save()).toBeNull();
    const row = providerRows([byName(section, 'City Care staff account')])[0]!;
    expect(providerColumns(false)[3]!.toggle!.disabled!(row)).toBe(true);
  });

  it('says when the list cannot be loaded', async () => {
    const api = new InMemoryIdentityProvidersApi();
    vi.spyOn(api, 'list')
      .mockRejectedValueOnce(new IdentityProviderError('denied', 'No permission.'))
      .mockRejectedValueOnce(new Error('offline'));
    const toasts = { show: vi.fn() };
    const injector = Injector.create({
      providers: [
        { provide: IdentityProvidersApi, useValue: api },
        { provide: Toasts, useValue: toasts },
      ],
    });
    runInInjectionContext(injector, () => new Section());
    runInInjectionContext(injector, () => new Section());
    await vi.waitFor(() => expect(toasts.show).toHaveBeenCalledTimes(2));
    expect(toasts.show).toHaveBeenCalledWith('error', 'No permission.');
    expect(toasts.show).toHaveBeenCalledWith(
      'error',
      'The providers could not be loaded. Reload the page to try again.',
    );
  });
});

describe('provider view', () => {
  it('describes a provider without a stored secret and offers the row actions', () => {
    expect(
      providerDetail({
        id: 'p',
        displayName: 'X',
        type: 'SAML',
        issuer: 'https://idp.example/',
        clientId: 'c',
        secretStored: false,
        allowedDomains: [],
        autoCreateUsers: false,
        enabled: false,
        tested: false,
      }),
    ).toBe('SAML · idp.example');
    expect(PROVIDER_ACTIONS.map((a) => a.label)).toEqual(['Edit', 'Test connection', 'Delete']);
    const tone = providerColumns(true)[2]!.tone!;
    expect(tone('Test passed' as never)).toBe('done');
    expect(tone('Not tested' as never)).toBe('waiting');
  });
});
