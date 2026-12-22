import { Injector, runInInjectionContext, signal } from '@angular/core';
import { ConnectionStatus, ShellSession } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { AdminOverview } from './admin-overview.page';
import { TopBar } from './top-bar';

const FACILITIES = [
  { id: 'f1', name: 'Main Hospital' },
  { id: 'f2', name: 'City Clinic' },
];

function session(permissions: string[] = []) {
  return {
    facilities: { available: signal(FACILITIES), current: signal(FACILITIES[1]) },
    user: signal({ username: 'tenant-admin' }),
    tenantName: signal('Demo Tenant'),
    displayName: signal('tenant-admin'),
    permissions: signal(permissions),
    licences: signal(['TEN', 'IAM', 'CFG', 'MDM', 'HUB']),
  } as unknown as ShellSession;
}

function create<T>(type: new () => T, shell: ShellSession): T {
  const injector = Injector.create({
    providers: [
      { provide: ShellSession, useValue: shell },
      { provide: ConnectionStatus, useValue: { online: signal(true), label: signal('Online') } },
    ],
  });
  return runInInjectionContext(injector, () => new type());
}

class Bar extends TopBar {
  readonly view = { name: this.facilityName, items: this.facilities, detail: this.accountDetail };
}

describe('top bar', () => {
  it('shows the current facility and lists all facilities with the current one ticked', () => {
    const bar = create(Bar, session());
    expect(bar.view.name()).toBe('City Clinic');
    expect(bar.view.items()).toEqual([
      { id: 'f1', label: 'Main Hospital', checked: false },
      { id: 'f2', label: 'City Clinic', checked: true },
    ]);
  });

  it('describes the signed-in account with the user name and the hospital', () => {
    expect(create(Bar, session()).view.detail()).toBe('tenant-admin · Demo Tenant');
  });
});

class Overview extends AdminOverview {
  readonly view = { groups: this.groups };
}

describe('Administration page', () => {
  it('lists the groups the user may open', () => {
    const page = create(Overview, session(['IAM.USER.VIEW', 'CFG.SETTINGS.VIEW']));
    expect(page.view.groups().map((group) => group.label)).toEqual(['Users and roles', 'Settings']);
  });
});
