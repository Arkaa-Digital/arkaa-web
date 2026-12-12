import { describe, expect, it } from 'vitest';
import { firstValueFrom, of, throwError } from 'rxjs';
import { meUrl, toSessionInfo } from './session-http';

const ME = {
  user: { id: '0190a010-0000-7000-8000-000000000001', displayName: 'Demo Administrator' },
  tenant: { id: '00000000-0000-4000-8000-000000000001', name: 'Demo Tenant' },
  facilities: [{ id: '0190a000-0000-7000-8000-000000000001', name: 'Demo Hospital' }],
  permissions: ['TEN.ORG.VIEW', 'IAM.USER.VIEW'],
  licensedModules: ['TEN', 'IAM'],
};

describe('GET /api/v1/me adapter (CORE-034)', () => {
  it('builds the session URL from the API base of the runtime config', () => {
    expect(meUrl('/api/')).toBe('/api/v1/me');
    expect(meUrl('https://hms.example.test/api/')).toBe('https://hms.example.test/api/v1/me');
  });

  it('maps the contract response to the shell session', () => {
    expect(toSessionInfo(ME)).toEqual({
      facilities: ME.facilities,
      permissions: ME.permissions,
      licences: ME.licensedModules,
      displayName: 'Demo Administrator',
      tenantName: 'Demo Tenant',
    });
  });

  it('reads the preview settings grant as the published code', () => {
    const info = toSessionInfo({ ...ME, permissions: ['TEN.ORG.VIEW', 'CFG.SETTING.VIEW'] });
    expect(info.permissions).toEqual(['TEN.ORG.VIEW', 'CFG.SETTINGS.VIEW']);
  });

  it('refuses a response that does not match the contract', () => {
    expect(() => toSessionInfo({ ...ME, facilities: undefined })).toThrow(/facilities/);
    expect(() => toSessionInfo({ ...ME, permissions: [3] })).toThrow(/permissions/);
    expect(() => toSessionInfo(null)).toThrow();
  });

  it('loads through the given HTTP getter and passes failures on', async () => {
    const { HttpSessionApi } = await import('./session-http');
    const urls: string[] = [];
    const api = new HttpSessionApi((url) => (urls.push(url), of(ME)), '/api/');
    expect((await firstValueFrom(api.load())).licences).toEqual(['TEN', 'IAM']);
    expect(urls).toEqual(['/api/v1/me']);
    const failing = new HttpSessionApi(() => throwError(() => new Error('403')), '/api/');
    await expect(firstValueFrom(failing.load())).rejects.toThrow('403');
  });
});
