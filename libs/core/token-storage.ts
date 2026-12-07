import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type Check = (value: unknown) => boolean;

const SECRET_KEY = /token|secret|password|credential|assertion|^code$/i;
const isText: Check = (v) => typeof v === 'string';
const isFlag: Check = (v) => typeof v === 'boolean' || v === 'true' || v === 'false';
const isPlain = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
/** Flat request parameters with primitive values and no credential-like names. */
const isParams: Check = (v) =>
  isPlain(v) &&
  Object.entries(v).every(
    ([key, item]) => !SECRET_KEY.test(key) && ['string', 'number', 'boolean'].includes(typeof item),
  );
/** Discovery document: endpoint URLs and capability lists, no credential-like names. */
const isDiscovery: Check = (v) =>
  isPlain(v) &&
  Object.entries(v).every(
    ([key, item]) =>
      !/secret|password|credential/i.test(key) &&
      (typeof item === 'string' ||
        typeof item === 'boolean' ||
        (Array.isArray(item) && item.every((x) => typeof x === 'string'))),
  );
/** Public signing keys only: a JWK set without private key members. */
const isPublicKeys: Check = (v) =>
  isPlain(v) &&
  Array.isArray(v['keys']) &&
  v['keys'].every((k) => isPlain(k) && !['d', 'p', 'q', 'dp', 'dq', 'qi', 'k'].some((m) => m in k));

/**
 * Flow data that must survive the redirect to the identity provider or a reload (no secrets:
 * public keys, discovery data, flow flags, state, nonce and PKCE verifier), each with the shape it
 * may have. Everything else (tokens, refresh token, user data, unknown fields, values of the wrong
 * shape) stays in memory only (frontend standard §9).
 */
const REDIRECT_FIELDS: Readonly<Record<string, Check>> = {
  authStateControl: isText,
  authNonce: isText,
  codeVerifier: isText,
  storageCodeFlowInProgress: isFlag,
  storageCustomParamsAuthRequest: isParams,
  authWellKnownEndPoints: isDiscovery,
  jwtKeys: isPublicKeys,
  session_state: isText,
  storageSilentRenewRunning: isText,
  storageCustomParamsRefresh: isParams,
  storageCustomParamsEndSession: isParams,
  redirect: isText,
  popupauth: isFlag,
};

/** Keeps only valid redirect fields of a serialised state; null when nothing is left or it is unreadable. */
export function redirectStateOnly(value: string | null): string | null {
  if (value === null) return null;
  try {
    const state = JSON.parse(value) as unknown;
    if (!isPlain(state)) return null;
    const kept: Record<string, unknown> = {};
    for (const [key, valid] of Object.entries(REDIRECT_FIELDS)) {
      if (Object.hasOwn(state, key) && valid(state[key])) kept[key] = state[key];
    }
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
      // Sanitise on read: state persisted by an earlier build may still hold tokens, so the
      // stored value is rewritten to the redirect fields (or removed) before it is returned.
      const stored = this.backing.getItem(key);
      const clean = redirectStateOnly(stored);
      if (stored !== null && clean !== stored) {
        if (clean === null) this.backing.removeItem(key);
        else this.backing.setItem(key, clean);
      }
      return clean;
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
