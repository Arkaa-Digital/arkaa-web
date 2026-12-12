import type { HttpCall, HttpSend } from './organisation-http';
import {
  type OverrideChange,
  type OverrideLevel,
  SettingsApi,
  SettingsError,
  type SettingDetail,
  type SettingKey,
  type SettingOverride,
  type SettingValue,
} from './settings';

type Json = Record<string, unknown>;

const ERRORS: Partial<Record<number, SettingsError['code']>> = {
  400: 'invalid-value',
  404: 'unknown-key',
  409: 'conflict',
};

/** Session scope the configuration service derives from the signed facility session. */
export interface SettingsSessionScope {
  /** The selected facility is the bearer session's facility. */
  signed: boolean;
  facilityId: string;
  facilityName: string;
  departments: { id: string; name: string }[];
}

/**
 * Live CFG-S01 scope from the bearer session: the service checks X-Facility-Id against the bearer
 * `facility_id` claim and takes the department from `department_id`. A shell facility other than
 * the bearer facility is not signed, so the adapter refuses it instead of sending the request.
 */
export function settingsSessionScope(
  selected: { id: string; name: string } | null,
  claims: { facilityId?: string; departmentId?: string } | null,
): SettingsSessionScope {
  const signed = !!selected && !!claims?.facilityId && selected.id === claims.facilityId;
  return {
    signed,
    facilityId: signed ? selected.id : '',
    facilityName: signed ? selected.name : '',
    departments:
      signed && claims?.departmentId
        ? [{ id: claims.departmentId, name: 'Signed department' }]
        : [],
  };
}

/**
 * CFG-S01 against the configuration service (CORE-031, /api/configuration/v1/settings).
 * The service owns values and revisions; key names, types and ranges come from the screen
 * catalog until the service publishes key metadata. Writes apply to the signed session scope,
 * so another facility answers "invalid-scope" without a call.
 */
export class HttpSettingsApi extends SettingsApi {
  /** Latest revision id per key and level, indexed by the version number shown to the screen. */
  private readonly revisions = new Map<string, string[]>();

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
    private readonly catalog: readonly SettingKey[],
    private readonly session: () => SettingsSessionScope,
    private readonly requestKey: () => string = () => crypto.randomUUID(),
  ) {
    super();
  }

  private url(path: string): string {
    return `${this.apiBaseUrl}configuration/v1/settings${path}`;
  }

  private async call(call: HttpCall): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body ?? {};
    const code = ERRORS[reply.status];
    if (code) throw new SettingsError(code);
    throw new Error(
      `Configuration service answered ${reply.status} for ${call.method} ${call.url}`,
    );
  }

  private keyOf(key: string): SettingKey {
    const found = this.catalog.find((k) => k.key === key);
    if (!found) throw new SettingsError('unknown-key');
    return found;
  }

  private get scope(): SettingsSessionScope {
    return this.session();
  }

  private scopeOf(level: OverrideLevel): { id: string | null; name: string } {
    if (level === 'tenant') return { id: null, name: 'Tenant' };
    if (level === 'facility') return { id: this.scope.facilityId, name: this.scope.facilityName };
    const department = this.scope.departments[0];
    return { id: department?.id ?? null, name: department?.name ?? 'Department' };
  }

  async listKeys(search = '') {
    const term = search.trim().toLowerCase();
    const groups = new Map<string, SettingKey[]>();
    for (const key of this.catalog) {
      if (term && !`${key.name} ${key.key}`.toLowerCase().includes(term)) continue;
      groups.set(key.module, [...(groups.get(key.module) ?? []), key]);
    }
    return [...groups].map(([module, keys]) => ({ module, keys }));
  }

  async get(key: string): Promise<SettingDetail> {
    const definition = this.keyOf(key);
    if (!this.scope.signed) throw new SettingsError('invalid-scope');
    const overrides: SettingOverride[] = [];
    // The service refuses department history when the signed session has no department.
    const levels: OverrideLevel[] = this.scope.departments.length
      ? ['tenant', 'facility', 'department']
      : ['tenant', 'facility'];
    for (const level of levels) {
      const path = `/${encodeURIComponent(key)}/overrides/${level.toUpperCase()}/versions`;
      // A level outside the key's allowed scope levels answers 400: the key has no override there.
      const items = await this.history(path);
      const ids = items.map((item) => String(item['id']));
      this.revisions.set(`${key}|${level}`, ids);
      // History is newest first (effective_from DESC).
      const latest = items[0];
      if (!latest || latest['cleared'] === true) continue;
      const scope = this.scopeOf(level);
      overrides.push({
        level,
        scopeId: scope.id,
        scopeName: scope.name,
        value: latest['value'] as SettingValue,
        pendingValue: null,
        version: ids.length,
      });
    }
    return { key: definition, overrides };
  }

  private async history(path: string): Promise<Json[]> {
    try {
      return ((await this.call({ method: 'GET', url: this.url(path) })) as Json[]) ?? [];
    } catch (error) {
      if (error instanceof SettingsError && error.code === 'invalid-value') return [];
      throw error;
    }
  }

  async departments(facilityId: string) {
    return facilityId === this.scope.facilityId ? this.scope.departments : [];
  }

  async setOverride(key: string, change: OverrideChange) {
    this.keyOf(key);
    if (!this.scope.signed || change.scopeId !== this.scopeOf(change.level).id) {
      throw new SettingsError('invalid-scope');
    }
    const ids = this.revisions.get(`${key}|${change.level}`) ?? [];
    if (change.expectedVersion !== ids.length) throw new SettingsError('conflict');
    const current = ids[0];
    await this.call({
      method: 'PUT',
      url: this.url(`/${encodeURIComponent(key)}/overrides/${change.level.toUpperCase()}`),
      body: { value: change.value },
      headers: {
        'Idempotency-Key': this.requestKey(),
        'If-Match': current ? `"${current}"` : '"none"',
      },
    });
    return { status: 'active' as const, detail: await this.get(key) };
  }
}
