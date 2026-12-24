import { describe, expect, it } from 'vitest';
import { buildMenu, type MenuItem } from './menu';

const items: MenuItem[] = [
  { label: 'Home', route: '/' },
  { label: 'Organisation', route: '/admin/org', permission: 'TEN.ORG.VIEW', module: 'TEN' },
  { label: 'Users', route: '/admin/users', permission: 'IAM.USER.VIEW', module: 'IAM' },
  { label: 'Registration', route: '/patients', permission: 'PAT.PATIENT.READ', module: 'PAT' },
];

describe('buildMenu', () => {
  it('shows only items the user may view and the tenant has licensed', () => {
    const menu = buildMenu(items, ['TEN.ORG.VIEW', 'PAT.PATIENT.READ'], ['TEN', 'IAM']);
    expect(menu.map((item) => item.label)).toEqual(['Home', 'Organisation']);
  });

  it('hides everything that needs a permission when the user has none', () => {
    expect(buildMenu(items, [], ['TEN', 'IAM', 'PAT']).map((item) => item.label)).toEqual(['Home']);
  });

  it('requires an exact permission match', () => {
    expect(buildMenu(items, ['TEN.ORG.EDIT', 'ten.org.view'], ['TEN'])).toHaveLength(1);
  });
});
