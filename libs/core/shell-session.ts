import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { firstValueFrom } from 'rxjs';
import { FacilityStore } from './facility';
import type { HttpFacilitySelectionApi } from './facility-selection-http';
import { readClaims, SessionApi, type SessionInfo, type UserClaims } from './session';

export const API_BASE_URL = new InjectionToken<string>('Arkaa API base URL', {
  factory: () => '/api/',
});

/**
 * Facility selection on the auth service (CORE-007); null keeps the permissions from
 * GET /api/v1/me (preview session of the compact demo).
 */
export const FACILITY_SELECTION = new InjectionToken<HttpFacilitySelectionApi | null>(
  'Arkaa facility selection',
  { factory: () => null },
);

function deviceStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

/** Signed-in user, tenant, facility, permissions and licences for the shell. */
@Injectable({ providedIn: 'root' })
export class ShellSession {
  private readonly oidc = inject(OidcSecurityService);
  private readonly api = inject(SessionApi);
  private readonly selection = inject(FACILITY_SELECTION);
  private readonly info = signal<SessionInfo | null>(null);
  private readonly selected = signal<string[] | null>(null);

  readonly user = signal<UserClaims | null>(null);
  readonly facilities = new FacilityStore(deviceStorage());
  /** Signed facility selection for this bearer session; renewed on each facility change. */
  readonly facilityToken = signal<string | null>(null);
  readonly permissions = computed(() => this.selected() ?? this.info()?.permissions ?? []);
  readonly licences = computed(() => this.info()?.licences ?? []);
  readonly ready = computed(() => this.info() !== null);
  /** Display name from GET /api/v1/me, else the sign-in name. */
  readonly displayName = computed(() => this.info()?.displayName ?? this.user()?.username ?? '');
  /** Tenant name from GET /api/v1/me; empty in the synthetic session. */
  readonly tenantName = computed(() => this.info()?.tenantName ?? '');

  async start(): Promise<void> {
    if (this.user()) return;
    const claims = readClaims(await firstValueFrom(this.oidc.getPayloadFromAccessToken()));
    const info = await firstValueFrom(this.api.load(claims));
    this.facilities.load(claims.userId, info.facilities);
    this.user.set(claims);
    this.info.set(info);
    const current = this.facilities.current();
    if (current) await this.selectFacility(current.id);
  }

  /** Switches facility; with the auth service, permissions follow the signed selection. */
  async selectFacility(facilityId: string): Promise<void> {
    this.facilities.select(facilityId);
    if (!this.selection) return;
    this.facilityToken.set(null);
    this.selected.set([]);
    const result = await this.selection.select(facilityId);
    this.facilityToken.set(result.facilityToken);
    this.selected.set(result.permissions);
  }

  signOut(): void {
    this.oidc.logoff().subscribe();
  }
}
