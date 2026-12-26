import {
  type ExportPage,
  type ExportPageRequest,
  exportCall,
  type HttpCall,
  type HttpSend,
  isExportId,
} from './organisation-http';
import {
  type Invite,
  UserApi,
  UserError,
  type UserErrorCode,
  type UserQuery,
  type UserStatus,
  type UserSummary,
} from './users';

type Body = Record<string, unknown>;

/** Page size asked of the service and the most pages read for one list. */
const PAGE_SIZE = 50;
const MAX_PAGES = 20;

const STATUS_FILTER: Partial<Record<UserStatus, string>> = {
  ACTIVE: 'enabled',
  LOCKED: 'locked',
  DISABLED: 'disabled',
};

/**
 * IAM-S01 on the CORE-042 user directory of the auth service (`/api/v1/identity/users`). Lists
 * carry no credentials and no mobile number. A user is created without facility or role (the
 * service assigns access in a separate audited step), sets their own password from the e-mail, and
 * signs in with the local part of the work e-mail. The live directory has no pending invitations.
 */
export class HttpUserApi extends UserApi {
  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {
    super();
  }

  private url(path = ''): string {
    return `${this.apiBaseUrl}v1/identity/users${path}`;
  }

  private async call(call: HttpCall): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    const code = String((reply.body as Body | null)?.['code'] ?? '');
    throw new UserError(problem(reply.status, code));
  }

  async search({ text = '', status, role }: UserQuery): Promise<UserSummary[]> {
    if (status === 'INVITED') return [];
    const params = listParams(text, status);
    params.set('size', String(PAGE_SIZE));
    const users: UserSummary[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      params.set('page', String(page));
      const body = ((await this.call({ method: 'GET', url: `${this.url()}?${params}` })) ??
        {}) as Body;
      const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
      users.push(...items.map(summary));
      const total = typeof body['total'] === 'number' ? body['total'] : 0;
      if (!items.length || users.length >= total) break;
    }
    return users.filter(matching(text, role));
  }

  /**
   * One page of an export (CORE-049): the page number is the cursor, at most 50 users a page (the
   * service maximum). The service records every id it returns under the export id; the role and
   * one-letter text filters are applied here, as on the screen. A missing or malformed export id
   * or cursor is refused before any call.
   */
  async exportUsers(request: ExportPageRequest & UserQuery): Promise<ExportPage<UserSummary>> {
    const page = request.cursor === null ? 0 : Number(request.cursor);
    if (!isExportId(request.exportId) || !Number.isInteger(page) || page < 0) {
      throw new UserError('not-allowed');
    }
    if (request.status === 'INVITED') return { rows: [], nextCursor: null };
    const size = Math.min(Math.max(request.limit ?? PAGE_SIZE, 1), PAGE_SIZE);
    const params = listParams(request.text ?? '', request.status);
    params.set('size', String(size));
    params.set('page', String(page));
    const body = ((await this.call(exportCall(`${this.url()}?${params}`, request))) ?? {}) as Body;
    const items = Array.isArray(body['items']) ? (body['items'] as Body[]) : [];
    const total = typeof body['total'] === 'number' ? body['total'] : 0;
    const more = items.length > 0 && (page + 1) * size < total;
    return {
      rows: items.map(summary).filter(matching(request.text ?? '', request.role)),
      nextCursor: more ? String(page + 1) : null,
    };
  }

  /** Creates the account without access; the chosen role and facility are assigned separately. */
  async invite({ name, email }: Invite): Promise<UserSummary> {
    const address = email.trim().toLowerCase();
    if (!name.trim()) throw new UserError('no-name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new UserError('invalid-email');
    const username = address.split('@')[0] ?? '';
    if (!/^[a-z0-9._-]{3,64}$/.test(username)) throw new UserError('invalid-email');
    const body = (await this.call({
      method: 'POST',
      url: this.url(),
      body: { name: name.trim(), username, email: address, facilityIds: [], roles: [] },
    })) as Body;
    return summary(body);
  }

  async disable(id: string): Promise<UserSummary> {
    return this.act(id, 'disable');
  }

  async enable(id: string): Promise<UserSummary> {
    return this.act(id, 'enable');
  }

  async unlock(id: string): Promise<UserSummary> {
    return this.act(id, 'unlock');
  }

  async sendPasswordReset(id: string): Promise<void> {
    await this.call({ method: 'POST', url: this.url(`/${encodeURIComponent(id)}/password-reset`) });
  }

  async resendInvitation(): Promise<void> {
    throw new UserError('not-allowed');
  }

  async cancelInvitation(): Promise<UserSummary> {
    throw new UserError('not-allowed');
  }

  private async act(id: string, action: string): Promise<UserSummary> {
    const path = `/${encodeURIComponent(id)}`;
    await this.call({ method: 'POST', url: this.url(`${path}/${action}`) });
    return summary((await this.call({ method: 'GET', url: this.url(path) })) as Body);
  }
}

function listParams(text: string, status: UserStatus | undefined): URLSearchParams {
  const params = new URLSearchParams();
  const term = text.trim();
  if (term.length >= 2) params.set('q', term.slice(0, 100));
  const filter = status ? STATUS_FILTER[status] : undefined;
  if (filter) params.set('status', filter);
  return params;
}

function matching(text: string, role: string | undefined): (user: UserSummary) => boolean {
  const needle = text.trim().toLowerCase();
  return (u) =>
    (!needle ||
      u.name.toLowerCase().includes(needle) ||
      u.login.includes(needle) ||
      u.email.toLowerCase().includes(needle)) &&
    (!role || u.roles.includes(role));
}

function problem(status: number, code: string): UserErrorCode {
  if (status === 403) return 'not-allowed';
  if (status === 404) return 'not-found';
  if (status === 409)
    return code === 'IDENTITY-SELF-DISABLE-REFUSED' ? 'self-disable' : 'duplicate-email';
  if (status === 422)
    return code === 'IDENTITY-USER-QUERY-TOO-BROAD' ? 'narrow-search' : 'invalid-email';
  if (code === 'IDENTITY-SESSIONS-NOT-ENDED') return 'sessions-not-ended';
  if (code === 'IDENTITY-USER-CREATED-INCOMPLETE') return 'created-incomplete';
  return 'unavailable';
}

function summary(body: Body | null): UserSummary {
  const value = body ?? {};
  const enabled = value['enabled'] === true;
  const locked = value['locked'] === true;
  const list = (key: string) =>
    Array.isArray(value[key]) ? (value[key] as unknown[]).map(String) : [];
  return {
    id: String(value['id'] ?? ''),
    name: String(value['name'] ?? ''),
    login: String(value['username'] ?? ''),
    email: String(value['email'] ?? ''),
    status: !enabled ? 'DISABLED' : locked ? 'LOCKED' : 'ACTIVE',
    roles: list('roles'),
    facilityIds: list('facilityIds'),
    lastLogin: undefined,
    lockedAt: null,
  };
}
