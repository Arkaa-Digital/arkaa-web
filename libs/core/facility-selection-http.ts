import type { HttpCall, HttpSend } from './organisation-http';

export type FacilitySelectionErrorCode = 'not-assigned' | 'session-ended';

export class FacilitySelectionError extends Error {
  constructor(readonly code: FacilitySelectionErrorCode) {
    super(code);
  }
}

export interface FacilitySelection {
  /** Short-lived signed selection bound to the current bearer token; renew it after a refresh. */
  facilityToken: string;
  permissions: string[];
}

const ERRORS: Partial<Record<number, FacilitySelectionErrorCode>> = {
  401: 'session-ended',
  403: 'not-assigned',
};

/**
 * Shell sign-in step 3 on the auth service (CORE-007): sign the facility choice
 * (`POST /api/auth/v1/me/facility`), then read the effective permissions for it
 * (`GET /api/auth/v1/me/permissions` with `X-Facility-Token`).
 */
export class HttpFacilitySelectionApi {
  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {}

  private url(path: string): string {
    return `${this.apiBaseUrl}auth/v1/me/${path}`;
  }

  private async call(call: HttpCall): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    const code = ERRORS[reply.status];
    if (code) throw new FacilitySelectionError(code);
    throw new Error(`Auth service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  async select(facilityId: string): Promise<FacilitySelection> {
    const signed = (await this.call({
      method: 'POST',
      url: this.url('facility'),
      body: { facilityId },
    })) as { facilityToken?: unknown } | null;
    const facilityToken = signed?.facilityToken;
    if (typeof facilityToken !== 'string' || !facilityToken) {
      throw new Error('Facility selection response: facilityToken missing');
    }
    const permissions = await this.call({
      method: 'GET',
      url: this.url('permissions'),
      headers: { 'X-Facility-Token': facilityToken, 'X-Facility-Id': facilityId },
    });
    if (!Array.isArray(permissions) || permissions.some((code) => typeof code !== 'string')) {
      throw new Error('Facility selection response: permissions must be a list of codes');
    }
    return { facilityToken, permissions: permissions as string[] };
  }
}
