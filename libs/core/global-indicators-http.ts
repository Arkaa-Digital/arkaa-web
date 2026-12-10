import {
  GlobalIndicatorApi,
  GlobalIndicatorError,
  type IndicatorDetail,
  type IndicatorSummary,
  type IndicatorValue,
} from './global-indicators';
import type { HttpCall, HttpSend } from './organisation-http';

/** Owner modules of the shared Phase 0 indicators (CORE-010 seed, configuration service). */
export const INDICATOR_MODULES = [
  'APT',
  'BILL',
  'CSSD',
  'DIET',
  'EMR',
  'ENC',
  'ER',
  'HR',
  'INS',
  'IPD',
  'LAB',
  'MDM',
  'OPD',
  'PAT',
  'PRC',
  'QLT',
  'TEN',
] as const;

type Json = Record<string, unknown>;
type Page = { items?: Json[]; nextCursor?: string | null };

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const ERRORS: Partial<Record<number, GlobalIndicatorError['code']>> = {
  400: 'empty-display',
  404: 'not-found',
  409: 'locked-value',
};

/**
 * MDM-S01/S02 against the configuration service (CORE-032, /api/configuration/v1/global-indicators).
 * The service stores the shared values; a tenant can only change or clear the display text, so
 * adding, reordering and deactivating values answer "locked-value" without a call.
 */
export class HttpGlobalIndicatorApi extends GlobalIndicatorApi {
  private readonly summaries = new Map<string, IndicatorSummary>();

  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
    private readonly modules: readonly string[] = INDICATOR_MODULES,
  ) {
    super();
  }

  private url(path: string): string {
    return `${this.apiBaseUrl}configuration/v1/global-indicators${path}`;
  }

  private async call(call: HttpCall): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body ?? {};
    const code = ERRORS[reply.status];
    if (code) throw new GlobalIndicatorError(code);
    throw new Error(
      `Configuration service answered ${reply.status} for ${call.method} ${call.url}`,
    );
  }

  /** Follows nextCursor until the last page. */
  private async all(path: string, query: string[]): Promise<Json[]> {
    const items: Json[] = [];
    let cursor: string | null = null;
    do {
      const params = cursor ? [...query, `cursor=${encodeURIComponent(cursor)}`] : query;
      const suffix = params.length ? `?${params.join('&')}` : '';
      const page = (await this.call({ method: 'GET', url: this.url(`${path}${suffix}`) })) as Page;
      items.push(...(page.items ?? []));
      cursor = text(page.nextCursor) || null;
    } while (cursor);
    return items;
  }

  async listByModule(search = '') {
    const term = search.trim().toLowerCase();
    const groups: { module: string; indicators: IndicatorSummary[] }[] = [];
    for (const module of this.modules) {
      const items = await this.all('', [`module=${encodeURIComponent(module)}`]);
      const indicators = items
        .map((item) => ({
          code: text(item['code']),
          name: text(item['name']),
          module,
          locked: item['locked'] === true,
        }))
        .filter(
          (s) =>
            !term || s.name.toLowerCase().includes(term) || s.code.toLowerCase().includes(term),
        );
      for (const summary of indicators) this.summaries.set(summary.code, summary);
      if (indicators.length) groups.push({ module, indicators });
    }
    return groups;
  }

  async get(indicator: string): Promise<IndicatorDetail> {
    const items = await this.all(`/${encodeURIComponent(indicator)}/values`, []);
    const summary = this.summaries.get(indicator) ?? {
      code: indicator,
      name: indicator,
      module: '',
      locked: true,
    };
    const values: IndicatorValue[] = items.map((item, index) => ({
      code: text(item['code']),
      display: text(item['label']) || text(item['value']),
      sortOrder: index + 1,
      activeFrom: '',
      active: true,
      mapping: null,
      locked: true,
    }));
    return { ...summary, values };
  }

  async addValue(): Promise<IndicatorDetail> {
    throw new GlobalIndicatorError('locked-value');
  }

  async relabel(indicator: string, code: string, display: string): Promise<IndicatorDetail> {
    const label = display.trim();
    if (!label) throw new GlobalIndicatorError('empty-display');
    const path = `/${encodeURIComponent(indicator)}/values/${encodeURIComponent(code)}/label`;
    await this.call({ method: 'PUT', url: this.url(path), body: { label } });
    return this.get(indicator);
  }

  async reorder(): Promise<IndicatorDetail> {
    throw new GlobalIndicatorError('locked-value');
  }

  async deactivate(): Promise<IndicatorDetail> {
    throw new GlobalIndicatorError('locked-value');
  }
}
