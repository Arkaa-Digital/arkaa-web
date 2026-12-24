import { buildMenu, type MenuItem } from '@arkaa/core';
import type { IconName } from '@arkaa/ui';

/** A left-navigation entry with its icon (DOC-007 01-app-shell). */
export interface NavItem extends MenuItem {
  icon: IconName;
}

/**
 * Left navigation: hospital work only (DOC-007). Administration lives under the gear.
 * Module remotes add their own entries (WEB-003) after these.
 */
export const HOSPITAL_MENU: readonly NavItem[] = [
  { label: 'Home', route: '/', icon: 'home' },
  {
    label: 'Patients',
    route: '/patients',
    permission: 'PAT.PATIENT.READ',
    module: 'PAT',
    icon: 'patients',
  },
  {
    label: 'My tasks',
    route: '/my-tasks',
    permission: 'HUB.S04.VIEW',
    module: 'HUB',
    icon: 'tasks',
  },
];

/** Icon for a module remote's menu entry until module.yaml carries one. */
export function withNavIcon(item: MenuItem): NavItem {
  return { ...item, icon: 'module' };
}

/** One destination inside an Administration group. */
export interface AdminPage extends MenuItem {
  permission: string;
  module: string;
}

/** A group of the Administration panel (DOC-007 02-administration-panel). */
export interface AdminGroup {
  id: string;
  label: string;
  description: string;
  icon: IconName;
  /** Pages in the order of the group's page links; the first visible one opens from the panel. */
  pages: readonly AdminPage[];
}

/**
 * Administration groups in the approved order. Security and sign-in (WEB-025), Licences and
 * Audit log have no screen yet: their groups appear once a page is listed for them.
 */
export const ADMIN_GROUPS: readonly AdminGroup[] = [
  {
    id: 'organisation',
    label: 'Organisation',
    description: 'Hospital profile, facilities, departments, wards and beds',
    icon: 'building',
    pages: [
      {
        label: 'Organisation',
        route: '/admin/organisation',
        permission: 'TEN.ORG.VIEW',
        module: 'TEN',
      },
      {
        label: 'Departments',
        route: '/admin/departments',
        permission: 'TEN.S03.VIEW',
        module: 'TEN',
      },
      { label: 'Wards and beds', route: '/admin/wards', permission: 'TEN.S04.VIEW', module: 'TEN' },
    ],
  },
  {
    id: 'users',
    label: 'Users and roles',
    description: 'Invite staff, assign roles, reset passwords',
    icon: 'patients',
    pages: [
      { label: 'Users', route: '/admin/users', permission: 'IAM.USER.VIEW', module: 'IAM' },
      { label: 'Roles', route: '/admin/roles', permission: 'IAM.ROLE.VIEW', module: 'IAM' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Configuration Centre for billing, numbering, patients and sessions',
    icon: 'sliders',
    pages: [
      {
        label: 'Settings',
        route: '/admin/settings',
        permission: 'CFG.SETTINGS.VIEW',
        module: 'CFG',
      },
    ],
  },
  {
    id: 'masters',
    label: 'Masters',
    description: 'Global Indicators and number series',
    icon: 'checklist',
    pages: [
      {
        label: 'Global Indicators',
        route: '/admin/masters',
        permission: 'MDM.MASTER.VIEW',
        module: 'MDM',
      },
      {
        label: 'Number series',
        route: '/admin/number-series',
        permission: 'CFG.NUM.VIEW',
        module: 'CFG',
      },
    ],
  },
  {
    id: 'workflows',
    label: 'Workflows',
    description: 'Approval and care pathways, runs and history',
    icon: 'workflow',
    pages: [
      {
        label: 'Library',
        route: '/admin/workflows',
        permission: 'HUB.WORKFLOW.VIEW',
        module: 'HUB',
      },
      { label: 'Runs', route: '/admin/workflow-runs', permission: 'HUB.S03.VIEW', module: 'HUB' },
    ],
  },
  {
    id: 'security',
    label: 'Security and sign-in',
    description: 'Password rules and single sign-on',
    icon: 'lock',
    pages: [
      {
        label: 'Security and sign-in',
        route: '/admin/security',
        permission: 'ADMIN.IDENTITY.READ',
        module: 'IAM',
      },
    ],
  },
  {
    id: 'licences',
    label: 'Licences',
    description: 'Modules in use, seats and renewal date',
    icon: 'key',
    pages: [],
  },
  {
    id: 'audit',
    label: 'Audit log',
    description: 'Who changed what, and when',
    icon: 'audit-log',
    pages: [],
  },
];

/** A group as one user sees it: only pages they may view, opened at the first of them. */
export interface VisibleAdminGroup extends AdminGroup {
  route: string;
}

/**
 * BR-SHL-01 for the Administration panel: a page shows when the user holds its VIEW permission
 * and the tenant has licensed its module; a group shows when it has at least one such page.
 */
export function visibleAdminGroups(
  groups: readonly AdminGroup[],
  permissions: readonly string[],
  licences: readonly string[],
): VisibleAdminGroup[] {
  return groups.flatMap((group) => {
    const pages = buildMenu(group.pages, permissions, licences) as AdminPage[];
    const first = pages[0];
    return first ? [{ ...group, pages, route: first.route }] : [];
  });
}

/** The Administration group and page that own a URL, for the breadcrumb and page links. */
export function adminLocation(
  groups: readonly VisibleAdminGroup[],
  url: string,
): { group: VisibleAdminGroup; page: AdminPage } | null {
  const path = url.split(/[?#]/)[0] ?? '';
  let best: { group: VisibleAdminGroup; page: AdminPage } | null = null;
  for (const group of groups) {
    for (const page of group.pages) {
      const owns = path === page.route || path.startsWith(`${page.route}/`);
      if (owns && (!best || page.route.length > best.page.route.length)) best = { group, page };
    }
  }
  return best;
}
