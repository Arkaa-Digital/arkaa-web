/** Deployment values read at start-up from /assets/config.json (standards/01: nothing compiled in). */
export interface RuntimeConfig {
  /** Keycloak realm issuer, e.g. http://localhost:8080/realms/arkaa-dev */
  authority: string;
  /** Public OIDC client with standard flow and PKCE (S256). */
  clientId: string;
  apiBaseUrl: string;
  /**
   * Screen domains that call the live platform APIs (for example ["organisation"]); the others keep
   * their in-memory adapters with synthetic data until their platform story is merged.
   */
  liveApis: string[];
}

export const RUNTIME_CONFIG_URL = '/assets/config.json';

export class RuntimeConfigError extends Error {}

const FIELDS = ['authority', 'clientId', 'apiBaseUrl'] as const;

export function parseRuntimeConfig(document: unknown): RuntimeConfig {
  if (typeof document !== 'object' || document === null) {
    throw new RuntimeConfigError(`${RUNTIME_CONFIG_URL} must hold a JSON object`);
  }
  const source = document as Record<string, unknown>;
  const config = {} as RuntimeConfig;
  for (const field of FIELDS) {
    const value = source[field];
    if (typeof value !== 'string' || !value.trim()) {
      throw new RuntimeConfigError(`${RUNTIME_CONFIG_URL}: ${field} is required`);
    }
    config[field] = value.trim();
  }
  const live = source['liveApis'] ?? [];
  if (!Array.isArray(live) || live.some((item) => typeof item !== 'string')) {
    throw new RuntimeConfigError(`${RUNTIME_CONFIG_URL}: liveApis must be a list of names`);
  }
  config.liveApis = live.map((item: string) => item.trim()).filter(Boolean);
  if (!isHttpUrl(config.authority)) {
    throw new RuntimeConfigError(`${RUNTIME_CONFIG_URL}: authority must be an http(s) URL`);
  }
  if (!isApiBase(config.apiBaseUrl)) {
    throw new RuntimeConfigError(
      `${RUNTIME_CONFIG_URL}: apiBaseUrl must be a path such as /api/ or an http(s) URL`,
    );
  }
  return config;
}

/** Absolute http(s) URL with a host and no credentials, query or fragment. */
function isHttpUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.hostname !== '' &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash
  );
}

/** Same-origin absolute path ending in "/" (not "//host"), or an http(s) URL ending in "/". */
function isApiBase(value: string): boolean {
  if (!value.endsWith('/')) return false;
  if (value.startsWith('/')) return !value.startsWith('//') && !/[?#\s\\]/.test(value);
  return isHttpUrl(value);
}

let loaded: RuntimeConfig | undefined;

/** Reads the config once before Angular starts; a missing or invalid file stops start-up. */
export async function loadRuntimeConfig(
  fetcher: (url: string, init: RequestInit) => Promise<Response> = (url, init) => fetch(url, init),
): Promise<RuntimeConfig> {
  const response = await fetcher(RUNTIME_CONFIG_URL, { cache: 'no-store' });
  if (!response.ok) {
    throw new RuntimeConfigError(`Could not read ${RUNTIME_CONFIG_URL} (${response.status})`);
  }
  loaded = parseRuntimeConfig(await response.json());
  return loaded;
}

/** The config read by loadRuntimeConfig. */
export function runtimeConfig(): RuntimeConfig {
  if (!loaded) throw new RuntimeConfigError('Runtime config not loaded');
  return loaded;
}

/** True when the runtime config switches this screen domain to the live platform API. */
export function isLiveApi(name: string): boolean {
  return loaded?.liveApis.includes(name) ?? false;
}
