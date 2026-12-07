import { describe, expect, it } from 'vitest';
import { TokenMemoryStorage } from './token-storage';

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function backingStore(): Backing & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

const signedIn = {
  authnResult: { access_token: 'synthetic-access', refresh_token: 'synthetic-refresh' },
  authzData: 'synthetic-access',
  reusable_refresh_token: 'synthetic-refresh',
  userData: { sub: 'user-1' },
  access_token_expires_at: 1_900_000_000_000,
  codeVerifier: 'synthetic-verifier',
  authStateControl: 'synthetic-state',
  authNonce: 'synthetic-nonce',
};

describe('TokenMemoryStorage', () => {
  it('keeps the full sign-in state in memory for this page', () => {
    const storage = new TokenMemoryStorage(backingStore());
    storage.write('arkaa-web', JSON.stringify(signedIn));
    expect(JSON.parse(storage.read('arkaa-web') as string)).toEqual(signedIn);
  });

  it('never writes tokens or user data to browser storage', () => {
    const backing = backingStore();
    new TokenMemoryStorage(backing).write('arkaa-web', JSON.stringify(signedIn));
    const persisted = backing.values.get('arkaa-web') as string;
    expect(persisted).not.toContain('synthetic-access');
    expect(persisted).not.toContain('synthetic-refresh');
    expect(persisted).not.toContain('user-1');
    expect(JSON.parse(persisted)).toEqual({
      codeVerifier: 'synthetic-verifier',
      authStateControl: 'synthetic-state',
      authNonce: 'synthetic-nonce',
    });
  });

  it('after a reload keeps only the flow data the sign-in redirect needs', () => {
    const backing = backingStore();
    new TokenMemoryStorage(backing).write('arkaa-web', JSON.stringify(signedIn));
    const reloaded = new TokenMemoryStorage(backing);
    const state = JSON.parse(reloaded.read('arkaa-web') as string);
    expect(state.codeVerifier).toBe('synthetic-verifier');
    expect(state.authnResult).toBeUndefined();
    expect(state.authzData).toBeUndefined();
  });

  it('persists only the redirect fields and drops unknown fields', () => {
    const backing = backingStore();
    new TokenMemoryStorage(backing).write(
      'arkaa-web',
      JSON.stringify({ ...signedIn, id_token: 'synthetic-id', futureField: 'synthetic-extra' }),
    );
    const persisted = backing.values.get('arkaa-web') as string;
    expect(persisted).not.toContain('synthetic-id');
    expect(persisted).not.toContain('synthetic-extra');
    expect(Object.keys(JSON.parse(persisted)).sort()).toEqual([
      'authNonce',
      'authStateControl',
      'codeVerifier',
    ]);
  });

  it('removes the key when no redirect field is left', () => {
    const backing = backingStore();
    backing.setItem('arkaa-web', 'old');
    new TokenMemoryStorage(backing).write(
      'arkaa-web',
      JSON.stringify({ authzData: 'synthetic-access' }),
    );
    expect(backing.values.has('arkaa-web')).toBe(false);
  });

  it('sanitises authentication state persisted by an earlier build when reading it', () => {
    const backing = backingStore();
    backing.setItem('arkaa-web', JSON.stringify(signedIn));
    const state = new TokenMemoryStorage(backing).read('arkaa-web') as string;
    expect(state).not.toContain('synthetic-access');
    expect(state).not.toContain('synthetic-refresh');
    expect(state).not.toContain('user-1');
    expect(JSON.parse(state).codeVerifier).toBe('synthetic-verifier');
  });

  it('reads unreadable persisted state as nothing', () => {
    const backing = backingStore();
    backing.setItem('arkaa-web', '[1,2]');
    expect(new TokenMemoryStorage(backing).read('arkaa-web')).toBeNull();
  });

  it('returns null for an unknown key', () => {
    expect(new TokenMemoryStorage(backingStore()).read('other')).toBeNull();
  });

  it('removes and clears only its own keys', () => {
    const backing = backingStore();
    backing.setItem('unrelated', 'kept');
    const storage = new TokenMemoryStorage(backing);
    storage.write('a', JSON.stringify({ codeVerifier: 'v' }));
    storage.write('b', JSON.stringify({ codeVerifier: 'w' }));
    storage.remove('a');
    expect(storage.read('a')).toBeNull();
    expect(backing.values.has('a')).toBe(false);
    storage.clear();
    expect(storage.read('b')).toBeNull();
    expect(backing.values.has('b')).toBe(false);
    expect(backing.values.get('unrelated')).toBe('kept');
  });

  it('keeps working in memory when browser storage is blocked or the value is not JSON', () => {
    const blocked: Backing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const storage = new TokenMemoryStorage(blocked);
    storage.write('arkaa-web', 'not-json');
    expect(storage.read('arkaa-web')).toBe('not-json');
    storage.remove('arkaa-web');
    storage.clear();
    expect(storage.read('arkaa-web')).toBeNull();
  });
  it('rewrites state persisted by an earlier build on read so storage holds no tokens', () => {
    const backing = backingStore();
    backing.setItem('arkaa-web', JSON.stringify(signedIn));
    new TokenMemoryStorage(backing).read('arkaa-web');
    const stored = backing.values.get('arkaa-web') as string;
    expect(stored).not.toContain('synthetic-access');
    expect(stored).not.toContain('synthetic-refresh');
    expect(JSON.parse(stored)).toEqual({
      codeVerifier: 'synthetic-verifier',
      authStateControl: 'synthetic-state',
      authNonce: 'synthetic-nonce',
    });
  });

  it('removes persisted state on read when no redirect field is left', () => {
    const backing = backingStore();
    backing.setItem('arkaa-web', JSON.stringify({ authzData: 'synthetic-access' }));
    expect(new TokenMemoryStorage(backing).read('arkaa-web')).toBeNull();
    expect(backing.values.has('arkaa-web')).toBe(false);
  });

  it('drops nested or credential-like request parameters and private signing keys', () => {
    const backing = backingStore();
    new TokenMemoryStorage(backing).write(
      'arkaa-web',
      JSON.stringify({
        storageCustomParamsAuthRequest: { ui_locales: 'en-IN', prompt: 'login' },
        storageCustomParamsRefresh: { refresh_token: 'synthetic-refresh' },
        storageCustomParamsEndSession: { nested: { access_token: 'synthetic-access' } },
        jwtKeys: { keys: [{ kty: 'RSA', n: 'synthetic-n', e: 'AQAB', d: 'synthetic-private' }] },
        authStateControl: { access_token: 'synthetic-access' },
        storageCodeFlowInProgress: true,
      }),
    );
    const persisted = backing.values.get('arkaa-web') as string;
    expect(persisted).not.toContain('synthetic-refresh');
    expect(persisted).not.toContain('synthetic-access');
    expect(persisted).not.toContain('synthetic-private');
    expect(JSON.parse(persisted)).toEqual({
      storageCustomParamsAuthRequest: { ui_locales: 'en-IN', prompt: 'login' },
      storageCodeFlowInProgress: true,
    });
  });

  it('keeps a public signing key set and the discovery document', () => {
    const backing = backingStore();
    const flow = {
      jwtKeys: { keys: [{ kty: 'RSA', kid: 'k1', n: 'synthetic-n', e: 'AQAB' }] },
      authWellKnownEndPoints: {
        issuer: 'http://localhost:8081/realms/arkaa',
        tokenEndpoint: 'http://localhost:8081/token',
      },
    };
    new TokenMemoryStorage(backing).write('arkaa-web', JSON.stringify(flow));
    expect(JSON.parse(backing.values.get('arkaa-web') as string)).toEqual(flow);
  });
});
