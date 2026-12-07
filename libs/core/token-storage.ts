import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Flow data that must survive the redirect to the identity provider or a reload (no secrets:
 * public keys, discovery data, flow flags, state, nonce and PKCE verifier). Everything else
 * (tokens, refresh token, user data, unknown fields) stays in memory only (frontend standard §9).
 */
const REDIRECT_FIELDS = [
  'authStateControl',
  'authNonce',
  'codeVerifier',
  'storageCodeFlowInProgress',
  'storageCustomParamsAuthRequest',
  'authWellKnownEndPoints',
  'jwtKeys',
  'session_state',
  'storageSilentRenewRunning',
  'storageCustomParamsRefresh',
  'storageCustomParamsEndSession',
  'redirect',
  'popupauth',
] as const;

/** Keeps only the redirect fields of a serialised state; null when nothing is left or it is unreadable. */
export function redirectStateOnly(value: string | null): string | null {
  if (value === null) return null;
  try {
    const state = JSON.parse(value) as unknown;
    if (state === null || typeof state !== 'object' || Array.isArray(state)) return null;
    const source = state as Record<string, unknown>;
    const kept: Record<string, unknown> = {};
    for (const key of REDIRECT_FIELDS) if (key in source) kept[key] = source[key];
    return Object.keys(kept).length === 0 ? null : JSON.stringify(kept);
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
      // Sanitise on read: state persisted by an earlier build may still hold tokens.
      return redirectStateOnly(this.backing.getItem(key));
    } catch {
      return null;
    }
  }

  write(key: string, value: string): void {
    this.memory.set(key, value);
    this.keys.add(key);
    const persisted = redirectStateOnly(value);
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
