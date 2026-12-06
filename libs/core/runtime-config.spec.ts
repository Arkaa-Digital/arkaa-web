import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  loadRuntimeConfig,
  parseRuntimeConfig,
  runtimeConfig,
  RuntimeConfigError,
} from './runtime-config';

const valid = {
  authority: 'http://localhost:8080/realms/arkaa-dev',
  clientId: 'arkaa-web',
  apiBaseUrl: '/api/',
};

const response = (body: unknown, ok = true) =>
  ({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body) }) as Response;

describe('runtime config (standards/01: no environment values compiled in)', () => {
  it('accepts a complete config and trims values', () => {
    expect(parseRuntimeConfig({ ...valid, clientId: ' arkaa-web ' })).toEqual(valid);
  });

  it.each(['authority', 'clientId', 'apiBaseUrl'])('rejects a missing or empty %s', (field) => {
    expect(() => parseRuntimeConfig({ ...valid, [field]: ' ' })).toThrow(RuntimeConfigError);
    expect(() => parseRuntimeConfig({ ...valid, [field]: undefined })).toThrow(field);
  });

  it('rejects a non-object document', () => {
    expect(() => parseRuntimeConfig(null)).toThrow(RuntimeConfigError);
    expect(() => parseRuntimeConfig('x')).toThrow(RuntimeConfigError);
  });

  it('rejects an authority that is not an http(s) URL', () => {
    expect(() => parseRuntimeConfig({ ...valid, authority: 'arkaa-dev' })).toThrow('authority');
  });

  it('loads /assets/config.json without the browser cache and keeps it for the app', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(valid));
    await expect(loadRuntimeConfig(fetcher)).resolves.toEqual(valid);
    expect(fetcher).toHaveBeenCalledWith('/assets/config.json', { cache: 'no-store' });
    expect(runtimeConfig()).toEqual(valid);
  });

  it('fails clearly when the file cannot be read', async () => {
    const fetcher = vi.fn().mockResolvedValue(response({}, false));
    await expect(loadRuntimeConfig(fetcher)).rejects.toThrow('/assets/config.json (404)');
  });
});

describe('runtimeConfig before loading', () => {
  it('throws when read before loadRuntimeConfig', async () => {
    vi.resetModules();
    const fresh = await import('./runtime-config');
    expect(() => fresh.runtimeConfig()).toThrow('not loaded');
  });
});

describe('shell sources', () => {
  it('compile in no identity provider address or client id', () => {
    for (const file of ['apps/shell/bootstrap.ts', 'apps/shell/main.ts']) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/realms\/|clientId:\s*'/);
    }
  });

  it('ship a development config.json that passes validation', () => {
    const file = JSON.parse(
      readFileSync('apps/shell/public/assets/config.json', 'utf8'),
    ) as unknown;
    expect(parseRuntimeConfig(file).clientId).toBe('arkaa-web');
  });
});
