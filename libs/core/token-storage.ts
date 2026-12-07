import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Only the redirect flow data that must survive navigation to the identity provider. */
const REDIRECT_FIELDS = [
  'authNonce',
  'authStateControl',
  'authWellKnownEndPoints',
  'codeVerifier',
  'storageCodeFlowInProgress',
  'storageCustomParamsAuthRequest',
] as const;

/** Keeps the allowed redirect fields; anything else (tokens, user data, unknown) is dropped. */
function redirectOnly(value: string | null): string | null {
  if (value === null) return null;
  try {
    const state = JSON.parse(value) as Record<string, unknown> | null;
    if (state === null || typeof state !== 'object' || Array.isArray(state)) return null;
    const kept: Record<string, unknown> = {};
    for (const key of REDIRECT_FIELDS) if (key in state) kept[key] = state[key];
    return JSON.stringify(kept);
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
      return redirectOnly(this.backing.getItem(key));
    } catch {
      return null;
    }
  }

  write(key: string, value: string): void {
    this.memory.set(key, value);
    this.keys.add(key);
    const persisted = redirectOnly(value);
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
