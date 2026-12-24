import { Injectable } from '@angular/core';

/** IAM-S03: roles are permission sets; default roles are read-only templates (BR-IAM-02). */
export interface PermissionEntry {
  module: string;
  screen: string;
  /** Standard actions plus module-specific ones (CANCEL, REFUND, SIGN). */
  actions: string[];
  /** Admin screens: a role holding any of their permissions must require MFA (BR-IAM-05). */
  admin?: boolean;
}

export interface RoleSummary {
  code: string;
  name: string;
  template: boolean;
  requiresMfa: boolean;
}

export interface RoleDetail extends RoleSummary {
  permissions: string[];
  holders: { id: string; name: string }[];
}

export type RoleErrorCode =
  | 'not-found'
  | 'invalid-code'
  | 'duplicate-code'
  | 'template-read-only'
  | 'invalid-permission'
  | 'platform-permission'
  | 'mfa-required';

const MESSAGES: Record<RoleErrorCode, string> = {
  'not-found': 'Role not found.',
  'invalid-code': 'Use 3 to 30 capital letters, digits or _ for the code, starting with a letter.',
  'duplicate-code': 'A role with this code already exists.',
  'template-read-only': 'Default roles are templates. Clone the role to change it.',
  'invalid-permission': 'One of the permissions is not in the catalogue.',
  'platform-permission': 'Platform permissions (SA.*) cannot be granted in a tenant.',
  'mfa-required': 'Roles with admin permissions must require MFA.',
};

export class RoleError extends Error {
  constructor(readonly code: RoleErrorCode) {
    super(MESSAGES[code]);
  }
}

/** Port for IAM-S03; WEB-005 provides the HTTP adapter from CORE-007. */
export abstract class RoleApi {
  abstract list(): Promise<RoleSummary[]>;
  abstract get(code: string): Promise<RoleDetail>;
  abstract clone(from: string, role: { code: string; name: string }): Promise<RoleDetail>;
  abstract setPermissions(
    code: string,
    permissions: string[],
    requiresMfa: boolean,
  ): Promise<RoleDetail>;
  abstract catalogue(): Promise<PermissionEntry[]>;
}

/** BR-IAM-01/02: MODULE.SCREEN.ACTION from the catalogue; SA.* never. Null when allowed. */
export function checkPermission(
  permission: string,
  catalogue: readonly PermissionEntry[],
): RoleErrorCode | null {
  const parts = /^([A-Z]+)\.([A-Z_]+)\.([A-Z]+)$/.exec(permission);
  if (!parts) return 'invalid-permission';
  const [, module, screen, action] = parts;
  if (module === 'SA') return 'platform-permission';
  const entry = catalogue.find((e) => e.module === module && e.screen === screen);
  return action !== undefined && entry?.actions.includes(action) ? null : 'invalid-permission';
}

export const holdsAdmin = (permissions: readonly string[], catalogue: readonly PermissionEntry[]) =>
  catalogue.some(
    (e) => e.admin && permissions.some((p) => p.startsWith(`${e.module}.${e.screen}.`)),
  );

const CATALOGUE: PermissionEntry[] = [
  { module: 'IAM', screen: 'USER', actions: ['VIEW', 'CREATE', 'EDIT'], admin: true },
  { module: 'IAM', screen: 'ROLE', actions: ['VIEW', 'CREATE', 'EDIT'], admin: true },
  { module: 'PAT', screen: 'PATIENT', actions: ['READ', 'CREATE', 'EDIT', 'IMPORT'] },
  { module: 'PAT', screen: 'CARD', actions: ['PRINT'] },
  {
    module: 'BIL',
    screen: 'INVOICE',
    actions: ['VIEW', 'CREATE', 'CANCEL', 'REFUND', 'PRINT', 'EXPORT'],
  },
  { module: 'BIL', screen: 'DISCOUNT', actions: ['VIEW', 'APPROVE'] },
  { module: 'OPD', screen: 'NOTE', actions: ['VIEW', 'CREATE', 'EDIT', 'SIGN'] },
];

type StoredRole = RoleDetail;

/** Synthetic default roles and users only. */
function seed(): StoredRole[] {
  const role = (
    code: string,
    name: string,
    requiresMfa: boolean,
    permissions: string[],
    holders: string[],
  ): StoredRole => ({
    code,
    name,
    template: true,
    requiresMfa,
    permissions,
    holders: holders.map((holder, i) => ({ id: `${code.toLowerCase()}-${i + 1}`, name: holder })),
  });
  return [
    role(
      'TENANT_ADMIN',
      'Tenant admin',
      true,
      ['IAM.USER.VIEW', 'IAM.USER.CREATE', 'IAM.USER.EDIT', 'IAM.ROLE.VIEW', 'IAM.ROLE.EDIT'],
      ['Test Admin 01'],
    ),
    role(
      'DOCTOR',
      'Doctor',
      false,
      ['PAT.PATIENT.READ', 'OPD.NOTE.VIEW', 'OPD.NOTE.CREATE', 'OPD.NOTE.SIGN'],
      ['Test Doctor 01', 'Test Doctor 02'],
    ),
    role(
      'FRONT_DESK',
      'Front desk',
      false,
      ['PAT.PATIENT.READ', 'PAT.PATIENT.CREATE', 'PAT.PATIENT.EDIT', 'PAT.CARD.PRINT'],
      ['Test Desk 01'],
    ),
  ];
}

const summary = ({ code, name, template, requiresMfa }: RoleDetail): RoleSummary => ({
  code,
  name,
  template,
  requiresMfa,
});

@Injectable()
export class InMemoryRoleApi extends RoleApi {
  private readonly roles = seed();

  async list() {
    return this.roles.map(summary);
  }

  async get(code: string) {
    return structuredClone(this.find(code));
  }

  async clone(from: string, role: { code: string; name: string }) {
    const source = this.find(from);
    if (!/^[A-Z][A-Z0-9_]{2,29}$/.test(role.code)) throw new RoleError('invalid-code');
    if (this.roles.some((r) => r.code === role.code)) throw new RoleError('duplicate-code');
    const copy: StoredRole = {
      ...structuredClone(source),
      code: role.code,
      name: role.name.trim() || role.code,
      template: false,
      holders: [],
    };
    this.roles.push(copy);
    return structuredClone(copy);
  }

  async setPermissions(code: string, permissions: string[], requiresMfa: boolean) {
    const role = this.find(code);
    if (role.template) throw new RoleError('template-read-only');
    for (const permission of permissions) {
      const problem = checkPermission(permission, CATALOGUE);
      if (problem) throw new RoleError(problem);
    }
    if (!requiresMfa && holdsAdmin(permissions, CATALOGUE)) throw new RoleError('mfa-required');
    role.permissions = [...new Set(permissions)];
    role.requiresMfa = requiresMfa;
    return structuredClone(role);
  }

  async catalogue() {
    return structuredClone(CATALOGUE);
  }

  private find(code: string): StoredRole {
    const role = this.roles.find((r) => r.code === code);
    if (!role) throw new RoleError('not-found');
    return role;
  }
}
