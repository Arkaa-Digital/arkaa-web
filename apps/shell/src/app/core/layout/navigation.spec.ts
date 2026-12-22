import { describe, expect, it } from 'vitest';
import {
  ADMIN_GROUPS,
  adminLocation,
  HOSPITAL_MENU,
  visibleAdminGroups,
  withNavIcon,
} from './navigation';

const ALL_LICENCES = ['TEN', 'IAM', 'CFG', 'MDM', 'HUB', 'PAT'];
const ADMIN = [
  'TEN.ORG.VIEW',
  'TEN.S03.VIEW',
  'TEN.S04.VIEW',
  'IAM.USER.VIEW',
  'IAM.ROLE.VIEW',
  'CFG.SETTINGS.VIEW',
  'CFG.NUM.VIEW',
  'MDM.MASTER.VIEW',
  'HUB.WORKFLOW.VIEW',
  'HUB.S03.VIEW',
];

describe('left navigation', () => {
  it('lists hospital work only, never an administration page', () => {
    expect(HOSPITAL_MENU.map((item) => item.label)).toEqual(['Home', 'Patients', 'My tasks']);
    expect(HOSPITAL_MENU.some((item) => item.route.startsWith('/admin'))).toBe(false);
  });

  it('gives module remotes a module icon', () => {
    expect(withNavIcon({ label: 'Module template', route: '/template', module: 'TPL' })).toEqual({
      label: 'Module template',
      route: '/template',
      module: 'TPL',
      icon: 'module',
    });
  });
});

describe('Administration panel', () => {
  it('keeps the approved group order', () => {
    expect(ADMIN_GROUPS.map((group) => group.label)).toEqual([
      'Organisation',
      'Users and roles',
      'Settings',
      'Masters',
      'Workflows',
      'Security and sign-in',
      'Licences',
      'Audit log',
    ]);
  });

  it('shows every group with a screen to an administrator, each opening at its first page', () => {
    const groups = visibleAdminGroups(ADMIN_GROUPS, ADMIN, ALL_LICENCES);
    expect(groups.map((group) => [group.label, group.route])).toEqual([
      ['Organisation', '/admin/organisation'],
      ['Users and roles', '/admin/users'],
      ['Settings', '/admin/settings'],
      ['Masters', '/admin/masters'],
      ['Workflows', '/admin/workflows'],
    ]);
  });

  it('hides pages without the VIEW permission and groups left with no page', () => {
    const groups = visibleAdminGroups(
      ADMIN_GROUPS,
      ['IAM.ROLE.VIEW', 'CFG.NUM.VIEW'],
      ALL_LICENCES,
    );
    expect(groups.map((group) => [group.label, group.route, group.pages.length])).toEqual([
      ['Users and roles', '/admin/roles', 1],
      ['Masters', '/admin/number-series', 1],
    ]);
  });

  it('hides pages of modules the tenant has not licensed', () => {
    const groups = visibleAdminGroups(ADMIN_GROUPS, ADMIN, ['IAM']);
    expect(groups.map((group) => group.label)).toEqual(['Users and roles']);
  });

  it('shows nothing to a user with no administration permission', () => {
    expect(visibleAdminGroups(ADMIN_GROUPS, ['HUB.S04.VIEW'], ALL_LICENCES)).toEqual([]);
  });
});

describe('administration location', () => {
  const groups = visibleAdminGroups(ADMIN_GROUPS, ADMIN, ALL_LICENCES);

  it('finds the group and page of an admin URL, including child routes and queries', () => {
    expect(adminLocation(groups, '/admin/roles')?.page.label).toBe('Roles');
    expect(adminLocation(groups, '/admin/workflows/pipelines?x=1')?.group.label).toBe('Workflows');
    expect(adminLocation(groups, '/admin/workflow-runs')?.page.label).toBe('Runs');
  });

  it('returns null outside administration and for pages the user cannot see', () => {
    expect(adminLocation(groups, '/')).toBeNull();
    expect(adminLocation(groups, '/admin/organisationx')).toBeNull();
    expect(adminLocation([], '/admin/users')).toBeNull();
  });
});
