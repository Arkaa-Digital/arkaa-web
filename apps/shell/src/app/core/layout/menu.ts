import type { MenuItem } from '@arkaa/core';

/** Shell menu. Module remotes add their own entries from module.yaml in WEB-003. */
export const SHELL_MENU: MenuItem[] = [
  { label: 'Home', route: '/' },
  {
    label: 'Organisation',
    route: '/admin/organisation',
    permission: 'TEN.ORG.VIEW',
    module: 'TEN',
  },
  { label: 'Departments', route: '/admin/departments', permission: 'TEN.S03.VIEW', module: 'TEN' },
  { label: 'Wards and beds', route: '/admin/wards', permission: 'TEN.S04.VIEW', module: 'TEN' },
  { label: 'Users and roles', route: '/admin/users', permission: 'IAM.USER.VIEW', module: 'IAM' },
  {
    label: 'Roles and permissions',
    route: '/admin/roles',
    permission: 'IAM.ROLE.VIEW',
    module: 'IAM',
  },
  { label: 'Settings', route: '/admin/settings', permission: 'CFG.SETTINGS.VIEW', module: 'CFG' },
  {
    label: 'Number series',
    route: '/admin/number-series',
    permission: 'CFG.NUM.VIEW',
    module: 'CFG',
  },
  { label: 'Masters', route: '/admin/masters', permission: 'MDM.MASTER.VIEW', module: 'MDM' },
  {
    label: 'Workflows',
    route: '/admin/workflows',
    permission: 'HUB.WORKFLOW.VIEW',
    module: 'HUB',
  },
  {
    label: 'Run monitor',
    route: '/admin/workflow-runs',
    permission: 'HUB.S03.VIEW',
    module: 'HUB',
  },
  { label: 'My tasks', route: '/my-tasks', permission: 'HUB.S04.VIEW', module: 'HUB' },
  { label: 'Registration', route: '/patients', permission: 'PAT.REG.VIEW', module: 'PAT' },
];
