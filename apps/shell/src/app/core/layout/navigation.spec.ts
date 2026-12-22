import { describe, expect, it } from 'vitest';
import { adminPanel, hospitalNav } from './navigation';

const ALL_LICENCES = ['TEN', 'IAM', 'CFG', 'MDM', 'HUB', 'PAT'];

describe('hospitalNav', () => {
  it('lists hospital work only, never administration pages', () => {
    const items = hospitalNav(['PAT.REG.VIEW', 'TEN.ORG.VIEW', 'CFG.SETTINGS.VIEW'], ALL_LICENCES);
    expect(items.map((i) => i.label)).toEqual(['Home', 'Patients']);
    expect(items.every((i) => !i.route.startsWith('/admin'))).toBe(true);
  });

  it('hides a module the tenant has not licensed even with the permission', () => {
    expect(hospitalNav(['PAT.REG.VIEW'], ['TEN']).map((i) => i.label)).toEqual(['Home']);
  });
});

describe('adminPanel', () => {
  it('is empty for a user with no administration permission', () => {
    expect(adminPanel(['PAT.REG.VIEW'], ALL_LICENCES)).toEqual([]);
  });

  it('shows the approved destinations in design order with their descriptions', () => {
    const all = [
      'TEN.ORG.VIEW',
      'IAM.USER.VIEW',
      'CFG.SETTINGS.VIEW',
      'MDM.MASTER.VIEW',
      'HUB.WORKFLOW.VIEW',
    ];
    const panel = adminPanel(all, ALL_LICENCES);
    expect(panel.map((i) => i.label)).toEqual([
      'Organisation',
      'Users and roles',
      'Settings',
      'Masters',
      'Workflows',
    ]);
    expect(panel[0]?.description).toBe('Hospital profile, facilities, departments, wards and beds');
  });

  it('opens the first page of a destination the user may view', () => {
    const panel = adminPanel(['TEN.S04.VIEW', 'CFG.NUM.VIEW', 'HUB.S03.VIEW'], ALL_LICENCES);
    expect(panel.map((i) => [i.label, i.route])).toEqual([
      ['Organisation', '/admin/wards'],
      ['Masters', '/admin/number-series'],
      ['Workflows', '/admin/workflow-runs'],
    ]);
  });

  it('keeps every page the user may view reachable from its destination', () => {
    const [organisation] = adminPanel(['TEN.ORG.VIEW', 'TEN.S04.VIEW'], ALL_LICENCES);
    expect(organisation?.pages).toEqual([
      { label: 'Organisation', route: '/admin/organisation' },
      { label: 'Wards and beds', route: '/admin/wards' },
    ]);
  });

  it('hides a destination whose module is not licensed', () => {
    expect(adminPanel(['IAM.USER.VIEW'], ['TEN'])).toEqual([]);
  });
});
