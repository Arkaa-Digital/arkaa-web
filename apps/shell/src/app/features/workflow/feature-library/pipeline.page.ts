import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpPipelineApi, PipelineError, type PipelineIssue, type PipelineRow } from '@arkaa/core';

const button = 'min-h-10 rounded border border-border px-3 disabled:opacity-50';
const field = 'rounded border border-border bg-surface p-2';

/**
 * HUB-S02 for pipelines on the CORE-016 workflow service (WEB-008): open a version, upload the
 * edited JSON as a new version, dry-run it on sample rows and publish it. Needs "pipelines" in
 * the runtime config liveApis; there is no in-memory pipeline adapter.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-pipeline-editor',
  template: `
    <section class="grid max-w-4xl gap-4 p-6">
      <h1 class="text-page font-semibold">Pipeline editor</h1>
      @if (!live) {
        <p role="status">
          Pipelines use the live workflow service. Add "pipelines" to liveApis in the runtime config
          to edit them here.
        </p>
      } @else {
        <div class="flex flex-wrap items-end gap-2">
          <label class="grid gap-1">
            Code
            <input [class]="field" [value]="code()" (input)="code.set($any($event.target).value)" />
          </label>
          <label class="grid gap-1">
            Version
            <input
              type="number"
              min="1"
              [class]="field"
              [value]="version()"
              (input)="version.set(+$any($event.target).value)"
            />
          </label>
          <button type="button" [class]="button" (click)="open()">Open</button>
        </div>
        <textarea
          aria-label="Definition (JSON)"
          rows="14"
          [class]="field + ' font-mono'"
          [value]="text()"
          (input)="text.set($any($event.target).value)"
        ></textarea>
        <button type="button" [class]="button + ' justify-self-start'" (click)="upload()">
          Upload as new version
        </button>
        <textarea
          aria-label="Sample rows (JSON list)"
          rows="6"
          [class]="field + ' font-mono'"
          [value]="samples()"
          (input)="samples.set($any($event.target).value)"
        ></textarea>
        <div class="flex gap-2">
          <button type="button" [class]="button" [disabled]="!version()" (click)="dryRun()">
            Dry run
          </button>
          <button type="button" [class]="button" [disabled]="!version()" (click)="publish()">
            Publish
          </button>
        </div>
        @if (issues().length) {
          <ul role="alert" class="text-error">
            @for (issue of issues(); track $index) {
              <li>{{ issue.path || 'Definition' }}: {{ issue.message }}</li>
            }
          </ul>
        }
        @if (message()) {
          <p role="status">{{ message() }}</p>
        }
        @if (output()) {
          <pre aria-label="Dry-run output" [class]="field + ' font-mono'">{{ output() }}</pre>
        }
      }
    </section>
  `,
})
export class PipelineEditor {
  private readonly api = inject(HttpPipelineApi, { optional: true });
  protected readonly live = this.api !== null;
  protected readonly button = button;
  protected readonly field = field;
  protected readonly code = signal('');
  protected readonly version = signal(0);
  protected readonly text = signal('');
  protected readonly samples = signal('[]');
  protected readonly output = signal('');
  protected readonly issues = signal<PipelineIssue[]>([]);
  protected readonly message = signal('');

  constructor() {
    // Opened from the library (CORE-041): ?code=...&version=... opens that version.
    const query = inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap;
    const code = query?.get('code')?.trim() ?? '';
    const version = Number(query?.get('version'));
    if (code && Number.isInteger(version) && version > 0) {
      this.code.set(code);
      this.version.set(version);
      void this.open();
    }
  }

  protected open(): Promise<void> {
    return this.run(async (api) => {
      const found = await api.get(this.code().trim(), this.version());
      this.text.set(found.text);
      this.output.set('');
    });
  }

  protected upload(): Promise<void> {
    return this.run(async (api) => {
      const saved = await api.upload(this.text());
      this.code.set(saved.code);
      this.version.set(saved.version);
      this.message.set(`Uploaded as version ${saved.version}.`);
    });
  }

  protected dryRun(): Promise<void> {
    return this.run(async (api) => {
      const rows = await api.dryRun(this.code().trim(), this.version(), this.sampleRows());
      this.output.set(JSON.stringify(rows, null, 2));
      this.message.set(`Dry run returned ${rows.length} row(s); nothing was written.`);
    });
  }

  protected publish(): Promise<void> {
    return this.run(async (api) => {
      await api.publish(this.code().trim(), this.version(), this.sampleRows());
      this.message.set(`Version ${this.version()} published.`);
    });
  }

  private sampleRows(): PipelineRow[] {
    let rows: unknown;
    try {
      rows = JSON.parse(this.samples());
    } catch {
      rows = null;
    }
    if (!Array.isArray(rows)) {
      throw new PipelineError('invalid', [
        { path: '/rows', message: 'Sample rows must be a JSON list' },
      ]);
    }
    return rows as PipelineRow[];
  }

  private async run(action: (api: HttpPipelineApi) => Promise<void>): Promise<void> {
    if (!this.api) return;
    this.issues.set([]);
    this.message.set('');
    try {
      await action(this.api);
    } catch (error) {
      if (!(error instanceof PipelineError)) {
        this.message.set('The workflow service could not be reached. Try again.');
        return;
      }
      this.issues.set(error.issues);
      if (!error.issues.length) this.message.set(error.message);
    }
  }
}
