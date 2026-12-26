import { describe, expect, it } from 'vitest';
import type { HttpCall, HttpReply } from './organisation-http';
import { UserError } from './users';
import { HttpUserApi } from './users-http';

const KAVYA = {
  id: 'u1',
  name: 'Kavya Iyer',
  username: 'kavya',
  email: 'kavya@citycare.example',
  mobile: null,
  enabled: true,
  locked: true,
  facilityIds: ['f1'],
  roles: ['NURSE'],
};
const ASHA = {
  ...KAVYA,
  id: 'u2',
  name: 'Asha Sharma',
  username: 'asha',
  email: 'asha@citycare.example',
  locked: false,
};

function fake(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const send = async (call: HttpCall): Promise<HttpReply> => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error('no reply queued');
    return reply;
  };
  return { calls, api: new HttpUserApi(send, '/api/') };
}

const page = (items: unknown[], total: number) => ({
  status: 200,
  body: { items, page: 0, size: 50, total },
});

describe('HttpUserApi', () => {
  it('reads every page of the tenant users and maps the account state', async () => {
    const { api, calls } = fake([page([KAVYA], 2), page([ASHA], 2)]);
    const users = await api.search({ text: 'a', status: 'ACTIVE' });
    expect(calls.map((c) => c.url)).toEqual([
      '/api/v1/identity/users?status=enabled&size=50&page=0',
      '/api/v1/identity/users?status=enabled&size=50&page=1',
    ]);
    expect(users[0]).toEqual({
      id: 'u1',
      name: 'Kavya Iyer',
      login: 'kavya',
      email: 'kavya@citycare.example',
      status: 'LOCKED',
      roles: ['NURSE'],
      facilityIds: ['f1'],
      lastLogin: undefined,
      lockedAt: null,
    });
    expect(users[1]!.status).toBe('ACTIVE');
    expect(JSON.stringify(users)).not.toContain('mobile');
  });

  it('sends the search text and filters by role on the page; no invitations exist', async () => {
    const { api, calls } = fake([page([KAVYA, { ...ASHA, roles: [], enabled: false }], 2)]);
    const users = await api.search({ text: ' kav ', role: 'NURSE' });
    expect(calls[0]!.url).toBe('/api/v1/identity/users?q=kav&size=50&page=0');
    expect(users.map((u) => u.id)).toEqual(['u1']);
    expect(await api.search({ status: 'INVITED' })).toEqual([]);
    const byMail = fake([page([KAVYA, ASHA], 2)]);
    expect((await byMail.api.search({ text: 'kavya@city' })).map((u) => u.id)).toEqual(['u1']);
    const empty = fake([{ status: 200, body: null }]);
    expect(await empty.api.search({})).toEqual([]);
  });

  it('creates the account without access and signs in with the e-mail local part', async () => {
    const { api, calls } = fake([{ status: 201, body: { ...ASHA, roles: [], facilityIds: [] } }]);
    const user = await api.invite({
      name: ' Asha Sharma ',
      email: 'Asha@CityCare.example',
      role: 'doctor',
      facilityId: 'f1',
    });
    expect(calls[0]).toEqual({
      method: 'POST',
      url: '/api/v1/identity/users',
      body: {
        name: 'Asha Sharma',
        username: 'asha',
        email: 'asha@citycare.example',
        facilityIds: [],
        roles: [],
      },
    });
    expect(user.roles).toEqual([]);
  });

  it('refuses invalid details before calling the service', async () => {
    const { api, calls } = fake([]);
    const invite = { name: 'A', email: 'a@b.example', role: 'doctor', facilityId: 'f1' };
    await expect(api.invite({ ...invite, name: ' ' })).rejects.toMatchObject({ code: 'no-name' });
    await expect(api.invite({ ...invite, email: 'x' })).rejects.toMatchObject({
      code: 'invalid-email',
    });
    await expect(api.invite(invite)).rejects.toMatchObject({ code: 'invalid-email' });
    expect(calls).toHaveLength(0);
  });

  it('runs an account action and reads the user again', async () => {
    const { api, calls } = fake([
      { status: 204, body: null },
      { status: 200, body: { ...KAVYA, locked: false } },
      { status: 204, body: null },
      { status: 200, body: { ...KAVYA, enabled: false } },
      { status: 204, body: null },
      { status: 200, body: ASHA },
      { status: 204, body: null },
    ]);
    expect((await api.unlock('u1')).status).toBe('ACTIVE');
    expect((await api.disable('u1')).status).toBe('DISABLED');
    await api.enable('u2');
    await api.sendPasswordReset('u 1');
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST /api/v1/identity/users/u1/unlock',
      'GET /api/v1/identity/users/u1',
      'POST /api/v1/identity/users/u1/disable',
      'GET /api/v1/identity/users/u1',
      'POST /api/v1/identity/users/u2/enable',
      'GET /api/v1/identity/users/u2',
      'POST /api/v1/identity/users/u%201/password-reset',
    ]);
    await expect(api.resendInvitation()).rejects.toMatchObject({ code: 'not-allowed' });
    await expect(api.cancelInvitation()).rejects.toMatchObject({ code: 'not-allowed' });
  });

  it('turns each refusal into a plain error code', async () => {
    const reply = (status: number, code?: string) => ({ status, body: code ? { code } : null });
    const { api } = fake([
      reply(403),
      reply(404),
      reply(409, 'IDENTITY-SELF-DISABLE-REFUSED'),
      reply(409, 'IDENTITY-USER-EXISTS'),
      reply(422, 'IDENTITY-USER-QUERY-TOO-BROAD'),
      reply(422, 'IDENTITY-USER-INVALID'),
      reply(503, 'IDENTITY-SESSIONS-NOT-ENDED'),
      reply(503, 'IDENTITY-USER-CREATED-INCOMPLETE'),
      reply(503, 'IDENTITY-DIRECTORY-UNAVAILABLE'),
    ]);
    const invite = { name: 'Asha', email: 'asha@b.example', role: 'doctor', facilityId: 'f1' };
    await expect(api.search({})).rejects.toMatchObject({ code: 'not-allowed' });
    await expect(api.unlock('x')).rejects.toMatchObject({ code: 'not-found' });
    await expect(api.disable('x')).rejects.toMatchObject({ code: 'self-disable' });
    await expect(api.invite(invite)).rejects.toMatchObject({ code: 'duplicate-email' });
    await expect(api.search({ status: 'LOCKED' })).rejects.toMatchObject({
      code: 'narrow-search',
    });
    await expect(api.invite(invite)).rejects.toMatchObject({ code: 'invalid-email' });
    await expect(api.disable('x')).rejects.toMatchObject({ code: 'sessions-not-ended' });
    await expect(api.invite(invite)).rejects.toMatchObject({ code: 'created-incomplete' });
    await expect(api.search({})).rejects.toMatchObject({ code: 'unavailable' });
  });

  describe('export pages', () => {
    const EXPORT_ID = '0190a000-0000-4000-8000-0000000000e2';

    it('reads one page with the export id header, the filters and at most 50 rows', async () => {
      const { api, calls } = fake([page([KAVYA, ASHA], 120)]);
      const result = await api.exportUsers({
        exportId: EXPORT_ID,
        cursor: '1',
        limit: 500,
        text: 'ka',
        status: 'LOCKED',
      });
      expect(calls[0]).toMatchObject({
        method: 'GET',
        url: '/api/v1/identity/users?q=ka&status=locked&size=50&page=1',
        headers: { 'X-Export-Id': EXPORT_ID },
      });
      expect(result.rows.map((u) => u.id)).toEqual(['u1']);
      expect(result.nextCursor).toBe('2');
    });

    it('starts at the first page and ends after the last one', async () => {
      const { api, calls } = fake([page([KAVYA, ASHA], 2)]);
      const result = await api.exportUsers({ exportId: EXPORT_ID, cursor: null, role: 'NURSE' });
      expect(calls[0]!.url).toBe('/api/v1/identity/users?size=50&page=0');
      expect(result.rows).toHaveLength(2);
      expect(result.nextCursor).toBeNull();
    });

    it('refuses a missing or malformed export id or cursor before calling', async () => {
      const { api, calls } = fake([]);
      await expect(api.exportUsers({ exportId: '', cursor: null })).rejects.toBeInstanceOf(
        UserError,
      );
      await expect(api.exportUsers({ exportId: EXPORT_ID, cursor: 'x' })).rejects.toBeInstanceOf(
        UserError,
      );
      expect(calls).toEqual([]);
    });

    it('fails a refused export page with no rows', async () => {
      const { api } = fake([{ status: 403, body: null }]);
      await expect(api.exportUsers({ exportId: EXPORT_ID, cursor: null })).rejects.toMatchObject({
        code: 'not-allowed',
      });
    });

    it('lists no invitations in an export', async () => {
      const { api, calls } = fake([]);
      const result = await api.exportUsers({
        exportId: EXPORT_ID,
        cursor: null,
        status: 'INVITED',
      });
      expect(result).toEqual({ rows: [], nextCursor: null });
      expect(calls).toEqual([]);
    });
  });
});
