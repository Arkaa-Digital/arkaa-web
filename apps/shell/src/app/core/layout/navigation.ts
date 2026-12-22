import { buildMenu, type MenuItem } from '@arkaa/core';

/**
 * Navigation as approved in DOC-007 (screens 01 and 02): the left navigation holds hospital work
 * only; administration lives in the panel under the gear. Hiding is not security; every API
 * checks again on the server (BR-SHL-01).
 */
const HOSPITAL_WORK: MenuItem[] = [
  { label: 'Home', route: '/' },
  { label: 'Patients', route: '/patients', permission: 'PAT.REG.VIEW', module: 'PAT' },
];

interface AdminPage {
  label: string;
  route: string;
  permission: string;
}

interface AdminDestination {
  label: string;
  description: string;
  module: string;
  /** Pages of the destination in order; the first one the user may view opens. */
  pages: AdminPage[];
}

const ADMINISTRATION: AdminDestination[] = [
  {
    label: 'Organisation',
    description: 'Hospital profile, facilities, departments, wards and beds',
    module: 'TEN',
    pages: [
      { label: 'Organisation', route: '/admin/organisation', permission: 'TEN.ORG.VIEW' },
      { label: 'Departments', route: '/admin/departments', permission: 'TEN.S03.VIEW' },
      { label: 'Wards and beds', route: '/admin/wards', permission: 'TEN.S04.VIEW' },
    ],
  },
  {
    label: 'Users and roles',
    description: 'Invite staff, assign roles, reset passwords',
    module: 'IAM',
    pages: [
      { label: 'Users', route: '/admin/users', permission: 'IAM.USER.VIEW' },
      { label: 'Roles and permissions', route: '/admin/roles', permission: 'IAM.ROLE.VIEW' },
    ],
  },
  {
    label: 'Settings',
    description: 'Configuration Centre for billing, numbering, patients and sessions',
    module: 'CFG',
    pages: [{ label: 'Settings', route: '/admin/settings', permission: 'CFG.SETTINGS.VIEW' }],
  },
  {
    label: 'Masters',
    description: 'Global Indicators and number series',
    module: 'MDM',
    pages: [
      { label: 'Global Indicators', route: '/admin/masters', permission: 'MDM.MASTER.VIEW' },
      { label: 'Number series', route: '/admin/number-series', permission: 'CFG.NUM.VIEW' },
    ],
  },
  {
    label: 'Workflows',
    description: 'Approval and care pathways, runs and history',
    module: 'HUB',
    pages: [
      { label: 'Workflows', route: '/admin/workflows', permission: 'HUB.WORKFLOW.VIEW' },
      { label: 'Run monitor', route: '/admin/workflow-runs', permission: 'HUB.S03.VIEW' },
    ],
  },
];

export interface AdminPanelItem {
  label: string;
  description: string;
  route: string;
  /** Every page of the destination the user may view, so each stays reachable. */
  pages: { label: string; route: string }[];
}

export function hospitalNav(permissions: readonly string[], licences: readonly string[]) {
  return buildMenu(HOSPITAL_WORK, permissions, licences);
}

export function adminPanel(
  permissions: readonly string[],
  licences: readonly string[],
): AdminPanelItem[] {
  const granted = new Set(permissions);
  const licensed = new Set(licences);
  return ADMINISTRATION.flatMap(({ label, description, module, pages }) => {
    const visible = licensed.has(module) ? pages.filter((p) => granted.has(p.permission)) : [];
    const first = visible[0];
    if (!first) return [];
    const links = visible.map((p) => ({ label: p.label, route: p.route }));
    return [{ label, description, route: first.route, pages: links }];
  });
}
