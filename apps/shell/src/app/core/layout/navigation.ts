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

interface AdminDestination {
  label: string;
  description: string;
  module: string;
  /** Pages of the destination in order; the first one the user may view opens. */
  pages: { route: string; permission: string }[];
}

const ADMINISTRATION: AdminDestination[] = [
  {
    label: 'Organisation',
    description: 'Hospital profile, facilities, departments, wards and beds',
    module: 'TEN',
    pages: [
      { route: '/admin/organisation', permission: 'TEN.ORG.VIEW' },
      { route: '/admin/departments', permission: 'TEN.S03.VIEW' },
      { route: '/admin/wards', permission: 'TEN.S04.VIEW' },
    ],
  },
  {
    label: 'Users and roles',
    description: 'Invite staff, assign roles, reset passwords',
    module: 'IAM',
    pages: [
      { route: '/admin/users', permission: 'IAM.USER.VIEW' },
      { route: '/admin/roles', permission: 'IAM.ROLE.VIEW' },
    ],
  },
  {
    label: 'Settings',
    description: 'Configuration Centre for billing, numbering, patients and sessions',
    module: 'CFG',
    pages: [{ route: '/admin/settings', permission: 'CFG.SETTINGS.VIEW' }],
  },
  {
    label: 'Masters',
    description: 'Global Indicators and number series',
    module: 'MDM',
    pages: [
      { route: '/admin/masters', permission: 'MDM.MASTER.VIEW' },
      { route: '/admin/number-series', permission: 'CFG.NUM.VIEW' },
    ],
  },
  {
    label: 'Workflows',
    description: 'Approval and care pathways, runs and history',
    module: 'HUB',
    pages: [
      { route: '/admin/workflows', permission: 'HUB.WORKFLOW.VIEW' },
      { route: '/admin/workflow-runs', permission: 'HUB.S03.VIEW' },
    ],
  },
];

export interface AdminPanelItem {
  label: string;
  description: string;
  route: string;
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
    const page = licensed.has(module) && pages.find((p) => granted.has(p.permission));
    return page ? [{ label, description, route: page.route }] : [];
  });
}
