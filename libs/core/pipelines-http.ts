import type { HttpCall, HttpSend } from './organisation-http';

/**
 * HUB-S02 for pipelines (kind PIPELINE) on the CORE-016 workflow service: upload a JSON
 * definition as a new version, read a version, dry-run it on sample rows and publish it.
 * Processes (kind PROCESS) stay on the in-memory WorkflowApi until CORE-017 is merged.
 */
export interface PipelineIssue {
  /** JSON pointer into the definition (or the request), empty when the server gives none. */
  path: string;
  message: string;
}

export interface PipelineVersion {
  code: string;
  version: number;
  /** The definition as indented JSON text for the editor. */
  text: string;
}

export type PipelineRow = Record<string, unknown>;

export type PipelineErrorCode = 'invalid' | 'not-found' | 'forbidden' | 'conflict';

const MESSAGES: Record<PipelineErrorCode, string> = {
  invalid: 'The pipeline definition has issues.',
  'not-found': 'Pipeline version not found.',
  forbidden: 'You do not have permission to edit pipelines.',
  conflict: 'This change was already sent with different content. Reload and try again.',
};

export class PipelineError extends Error {
  constructor(
    readonly code: PipelineErrorCode,
    readonly issues: PipelineIssue[] = [],
  ) {
    super(MESSAGES[code]);
  }
}

const LOCATED = /^(\/[^:]*|): (.*)$/s;

/**
 * Reads the `errors` list of a HUB-PIPELINE-INVALID answer: "<pointer>: <message>" strings from
 * the service, or `{ field, message }` entries once the error interceptor has mapped them.
 */
export function parsePipelineIssues(errors: unknown): PipelineIssue[] {
  if (!Array.isArray(errors)) return [];
  return errors.flatMap((entry: unknown): PipelineIssue[] => {
    if (typeof entry === 'string') {
      const match = LOCATED.exec(entry);
      return [
        match ? { path: match[1] ?? '', message: match[2] ?? '' } : { path: '', message: entry },
      ];
    }
    if (typeof entry !== 'object' || entry === null) return [];
    const { field, message } = entry as Record<string, unknown>;
    return typeof message === 'string'
      ? [{ path: typeof field === 'string' ? field : '', message }]
      : [];
  });
}

const ERRORS: Record<number, PipelineErrorCode> = {
  403: 'forbidden',
  404: 'not-found',
  409: 'conflict',
};

export class HttpPipelineApi {
  constructor(
    private readonly send: HttpSend,
    private readonly apiBaseUrl: string,
  ) {}

  private url(path = ''): string {
    return `${this.apiBaseUrl}workflow/v1/pipelines${path}`;
  }

  private versionUrl(code: string, version: number, action = ''): string {
    return this.url(`/${encodeURIComponent(code)}/versions/${version}${action}`);
  }

  private async call(call: HttpCall): Promise<unknown> {
    const reply = await this.send(call);
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    if (reply.status === 422 || reply.status === 400) {
      const body = (reply.body ?? {}) as Record<string, unknown>;
      throw new PipelineError('invalid', parsePipelineIssues(body['errors']));
    }
    const code = ERRORS[reply.status];
    if (code) throw new PipelineError(code);
    throw new Error(`Workflow service answered ${reply.status} for ${call.method} ${call.url}`);
  }

  /** Uploads the editor text as a new version; existing versions never change. */
  async upload(text: string): Promise<{ code: string; version: number }> {
    let definition: unknown;
    try {
      definition = JSON.parse(text);
    } catch {
      throw new PipelineError('invalid', [
        { path: '', message: 'The definition is not valid JSON' },
      ]);
    }
    const body = (await this.call({ method: 'POST', url: this.url(), body: definition })) as Record<
      string,
      unknown
    >;
    return { code: String(body['code'] ?? ''), version: Number(body['version'] ?? 0) };
  }

  async get(code: string, version: number): Promise<PipelineVersion> {
    const body = await this.call({ method: 'GET', url: this.versionUrl(code, version) });
    return { code, version, text: JSON.stringify(body, null, 2) };
  }

  /** Runs the version on the sample rows without writing anything; returns the output rows. */
  async dryRun(
    code: string,
    version: number,
    rows: PipelineRow[],
    references: Record<string, PipelineRow[]> = {},
  ): Promise<PipelineRow[]> {
    const body = await this.call({
      method: 'POST',
      url: this.versionUrl(code, version, ':dry-run'),
      body: { rows, references },
    });
    return Array.isArray(body) ? (body as PipelineRow[]) : [];
  }

  /** Publishes the version; the server re-runs the sample rows first (BR-HUB-02). */
  async publish(
    code: string,
    version: number,
    rows: PipelineRow[],
    references: Record<string, PipelineRow[]> = {},
  ): Promise<void> {
    if (!rows.length) {
      throw new PipelineError('invalid', [
        { path: '/rows', message: 'publication requires sample rows' },
      ]);
    }
    await this.call({
      method: 'POST',
      url: this.versionUrl(code, version, ':publish'),
      body: { rows, references },
    });
  }
}
