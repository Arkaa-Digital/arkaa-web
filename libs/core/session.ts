import { Injectable } from '@angular/core';
import { type Observable, of } from 'rxjs';
import type { Facility } from './facility';

export interface UserClaims {
  userId: string;
  username: string;
  tenantId: string;
  roles: string[];
  /** Signed department scope (`department_id` claim), when the identity provider sets one. */
  departmentId?: string;
  /** Bearer facility scope (`facility_id` claim), when the identity provider sets one. */
  facilityId?: string;
}

/** What the shell needs after sign-in: facilities, effective permissions and licensed modules. */
export interface SessionInfo {
  facilities: Facility[];
  permissions: string[];
  licences: string[];
  /** From GET /api/v1/me (CORE-034); absent in the synthetic session. */
  displayName?: string;
  tenantName?: string;
}

interface TokenPayload {
  sub?: string;
  preferred_username?: string;
  tenant_id?: string;
  department_id?: string;
  facility_id?: string;
  realm_access?: { roles?: string[] };
}

export function readClaims(payload: TokenPayload): UserClaims {
  if (!payload.sub) throw new Error('Token has no subject');
  if (!payload.tenant_id) throw new Error('Token has no tenant_id claim');
  return {
    userId: payload.sub,
    username: payload.preferred_username ?? payload.sub,
    tenantId: payload.tenant_id,
    roles: payload.realm_access?.roles ?? [],
    ...(payload.department_id ? { departmentId: payload.department_id } : {}),
    ...(payload.facility_id ? { facilityId: payload.facility_id } : {}),
  };
}

/** Port for the IAM/ENT session lookup. Replaced by the auth service adapter in CORE-007. */
export abstract class SessionApi {
  abstract load(claims: UserClaims): Observable<SessionInfo>;
}

const ADMIN = [
  'TEN.ORG.VIEW',
  'TEN.S03.VIEW',
  'TEN.S04.VIEW',
  'IAM.USER.VIEW',
  'IAM.ROLE.VIEW',
  'ADMIN.IDENTITY.READ',
  'ADMIN.IDENTITY.MANAGE',
  'CFG.SETTINGS.VIEW',
  'CFG.NUM.VIEW',
  'CFG.NUM.EDIT',
  'MDM.MASTER.VIEW',
  'HUB.WORKFLOW.VIEW',
  'HUB.S03.VIEW',
  'HUB.S04.VIEW',
];

/** Front office registers patients and prints their card and slip (FRONT_DESK role). */
const FRONT_OFFICE = ['HUB.S04.VIEW', 'PAT.PATIENT.READ', 'PAT.PATIENT.CREATE', 'PAT.CARD.PRINT'];
/** Medical records imports patients from earlier systems (PAT-S07); it does not register at the desk. */
const MEDICAL_RECORDS = ['HUB.S04.VIEW', 'PAT.PATIENT.READ', 'PAT.PATIENT.IMPORT'];

/** Synthetic data only, until CORE-007 provides GET /session. */
@Injectable()
export class MockSessionApi extends SessionApi {
  load(claims: UserClaims): Observable<SessionInfo> {
    const admin = claims.roles.some((role) => role === 'super-admin' || role === 'tenant-admin');
    return of({
      facilities: [
        { id: '0190a000-0000-7000-8000-000000000001', name: 'Main Hospital' },
        { id: '0190a000-0000-7000-8000-000000000002', name: 'City Clinic' },
      ],
      // HUB-S04 is for all staff; front office registers patients (PAT-S01).
      permissions: admin
        ? ADMIN
        : claims.roles.includes('front-office')
          ? FRONT_OFFICE
          : claims.roles.includes('medical-records')
            ? MEDICAL_RECORDS
            : ['HUB.S04.VIEW'],
      licences: ['TEN', 'IAM', 'CFG', 'MDM', 'HUB', 'TPL', 'PAT'],
    });
  }
}
