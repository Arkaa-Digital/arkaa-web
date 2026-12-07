import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Tokens and user data: kept in memory only (frontend standard §5.1). */
const MEMORY_ONLY = [
  'authnResult',
  'authzData',
  'reusable_refresh_token',
  'userData',
  'access_token_expires_at',
] as const;

function withoutTokens(value: string): string | null {
  try {
    const state = JSON.parse(value) as Record<string, unknown>;
    if (state === null || typeof state !== 'object') return null;
    for (const key of MEMORY_ONLY) delete state[key];
    return JSON.stringify(state);
  } catch {
    return null;
  }
}

/**
 * Sign-in state store for the OIDC client. The full state (tokens included) lives in memory
 * for the page; browser storage receives only the flow data (PKCE verifier, state, nonce) that
 * must survive the redirect to the identity provider. After a reload the user signs in again
 * silently through the identity provider session.
 */
export class TokenMemoryStorage implements AbstractSecurityStorage {
  private readonly memory = new Map<string, string>();
  private readonly keys = new Set<string>();

  constructor(private readonly backing: Backing) {}

  read(key: string): string | null {
    const value = this.memory.get(key);
    if (value !== undefined) return value;
    try {
      return this.backing.getItem(key);
    } catch {
      return null;
    }
  }

  write(key: string, value: string): void {
    this.memory.set(key, value);
    this.keys.add(key);
    const persisted = withoutTokens(value);
    try {
      if (persisted === null) this.backing.removeItem(key);
      else this.backing.setItem(key, persisted);
    } catch {
      // Browser storage blocked: the state stays in memory for this page.
    }
  }

  remove(key: string): void {
    this.memory.delete(key);
    this.keys.delete(key);
    try {
      this.backing.removeItem(key);
    } catch {
      // Nothing persisted when storage is blocked.
    }
  }

  clear(): void {
    for (const key of [...this.keys]) this.remove(key);
  }
}
