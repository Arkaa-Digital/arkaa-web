import { map, type Observable } from 'rxjs';
import { SessionApi, type SessionInfo } from './session';

/** `GET /api/v1/me` (CORE-034), relative to the API base of the runtime config. */
export function meUrl(apiBaseUrl: string): string {
  return `${apiBaseUrl}v1/me`;
}

function strings(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`Session response: ${field} must be a list of codes`);
  }
  return value as string[];
}

function named(value: unknown, field: string): { id: string; name: string } {
  const item = value as { id?: unknown; name?: unknown } | null;
  if (typeof item?.id !== 'string' || typeof item.name !== 'string') {
    throw new Error(`Session response: ${field} needs an id and a name`);
  }
  return { id: item.id, name: item.name };
}

/**
 * Permission codes of the compact preview session that predate the published service codes; they
 * are read as the published code so the preview keeps its menu (CORE-031 uses CFG.SETTINGS.VIEW).
 */
const PREVIEW_CODES: Readonly<Record<string, string>> = {
  'CFG.SETTING.VIEW': 'CFG.SETTINGS.VIEW',
};

/** Maps the CORE-034 contract to what the shell uses; a response off the contract stops sign-in. */
export function toSessionInfo(body: unknown): SessionInfo {
  if (typeof body !== 'object' || body === null) throw new Error('Session response is empty');
  const me = body as Record<string, unknown>;
  if (!Array.isArray(me['facilities'])) throw new Error('Session response: facilities missing');
  const user = me['user'] as { displayName?: unknown } | undefined;
  if (typeof user?.displayName !== 'string') throw new Error('Session response: user missing');
  return {
    facilities: me['facilities'].map((facility) => named(facility, 'facilities')),
    permissions: strings(me['permissions'], 'permissions').map(
      (code) => PREVIEW_CODES[code] ?? code,
    ),
    licences: strings(me['licensedModules'], 'licensedModules'),
    displayName: user.displayName,
    tenantName: named(me['tenant'], 'tenant').name,
  };
}

/** Session from the platform (WEB-023); tenant and user come from the signed token only. */
export class HttpSessionApi extends SessionApi {
  constructor(
    private readonly get: (url: string) => Observable<unknown>,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  load(): Observable<SessionInfo> {
    return this.get(meUrl(this.apiBaseUrl)).pipe(map(toSessionInfo));
  }
}
