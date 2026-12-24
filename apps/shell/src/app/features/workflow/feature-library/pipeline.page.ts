import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpPipelineApi, PipelineError, type PipelineIssue, type PipelineRow } from '@arkaa/core';
import { Button, Field, FieldInput, Notice, PageHeader, StatusChip } from '@arkaa/ui';

const card = 'rounded-card border border-border bg-surface';
const cardHead = 'flex items-center gap-2 border-b border-border px-4 py-3';
const mono = 'font-mono leading-6';

/**
 * HUB-S02 for pipelines on the CORE-016 workflow service (WEB-008), laid out per DOC-007 08b:
 * open a version, save the edited definition as a new version, test it on sample rows (nothing is
 * written) and publish it. Without the live workflow service the page explains that and offers
 * nothing; there is no in-memory pipeline adapter.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-pipeline-editor',
  imports: [Button, Field, FieldInput, Notice, PageHeader, StatusChip],
  template: `
    <arkaa-page-header
      title="Pipeline editor"
      description="Data pipelines change only when a tested version is published."
    >
      @if (live) {
        <button
          actions
          arkaaButton
          variant="secondary"
          type="button"
          [disabled]="!version()"
          (click)="dryRun()"
        >
          Test with sample data
        </button>
      }
      @if (live) {
        <button actions arkaaButton type="button" [disabled]="!version()" (click)="publish()">
          Publish version {{ version() || '' }}
        </button>
      }
    </arkaa-page-header>
    @if (!live) {
      <arkaa-notice title="Pipelines are not available on this server" role="status">
        Pipelines are edited on the live workflow service. Ask your administrator to turn it on.
      </arkaa-notice>
    } @else {
      <div class="grid gap-4 pb-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section [class]="card + ' self-start'">
          <div [class]="cardHead + ' flex-wrap'">
            <h2 class="m-0 text-section font-semibold">Pipeline definition</h2>
            <span class="flex-1"></span>
            <arkaa-status-chip [tone]="issues().length ? 'danger' : 'done'">
              {{ issues().length ? issues().length + ' to fix' : 'No problems found' }}
            </arkaa-status-chip>
          </div>
          <div class="grid gap-4 p-4">
            <div class="flex flex-wrap items-end gap-3">
              <arkaa-field label="Pipeline code" class="min-w-48 flex-1">
                <input arkaaInput [value]="code()" (input)="code.set($any($event.target).value)" />
              </arkaa-field>
              <arkaa-field label="Version" class="w-28">
                <input
                  arkaaInput
                  type="number"
                  min="1"
                  [value]="version()"
                  (input)="version.set(+$any($event.target).value)"
                />
              </arkaa-field>
              <button arkaaButton variant="secondary" type="button" (click)="open()">Open</button>
            </div>
            <arkaa-field label="Definition" hint="Saving keeps every earlier version unchanged.">
              <textarea
                arkaaInput
                rows="14"
                spellcheck="false"
                [class]="mono"
                [value]="text()"
                (input)="text.set($any($event.target).value)"
              ></textarea>
            </arkaa-field>
            <div>
              <button arkaaButton variant="secondary" type="button" (click)="upload()">
                Save as new version
              </button>
            </div>
            @if (issues().length) {
              <ul
                role="alert"
                class="m-0 grid gap-1 border-t border-border pt-3 text-body text-error"
              >
                @for (issue of issues(); track $index) {
                  <li>{{ issue.path || 'Definition' }}: {{ issue.message }}</li>
                }
              </ul>
            }
          </div>
        </section>
        <aside class="grid content-start gap-4">
          <section [class]="card" aria-labelledby="pl-samples">
            <div [class]="cardHead">
              <h2 id="pl-samples" class="m-0 text-section font-semibold">Sample rows</h2>
            </div>
            <div class="grid gap-3 p-4">
              <arkaa-field
                label="Sample rows"
                hint="A list of rows; nothing is written when you test."
              >
                <textarea
                  arkaaInput
                  rows="6"
                  spellcheck="false"
                  [class]="mono"
                  [value]="samples()"
                  (input)="samples.set($any($event.target).value)"
                ></textarea>
              </arkaa-field>
            </div>
          </section>
          <section [class]="card" aria-labelledby="pl-result">
            <div [class]="cardHead">
              <h2 id="pl-result" class="m-0 text-section font-semibold">Test result</h2>
            </div>
            <div class="grid gap-3 p-4" aria-live="polite">
              @if (message()) {
                <p role="status" class="m-0 text-body">{{ message() }}</p>
              }
              @if (output()) {
                <pre
                  aria-label="Test output"
                  class="m-0 max-h-80 overflow-auto rounded bg-surface-muted p-3 text-caption"
                  [class]="mono"
                  >{{ output() }}</pre>
              } @else if (!message()) {
                <p class="m-0 text-body text-text-muted">
                  Not tested yet. Test with sample data before you publish.
                </p>
              }
            </div>
          </section>
        </aside>
      </div>
    }
  `,
})
export class PipelineEditor {
  private readonly api = inject(HttpPipelineApi, { optional: true });
  protected readonly live = this.api !== null;
  protected readonly card = card;
  protected readonly cardHead = cardHead;
  protected readonly mono = mono;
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
      this.message.set(`Saved as version ${saved.version}.`);
    });
  }

  protected dryRun(): Promise<void> {
    return this.run(async (api) => {
      const rows = await api.dryRun(this.code().trim(), this.version(), this.sampleRows());
      this.output.set(JSON.stringify(rows, null, 2));
      this.message.set(
        `The test returned ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}; nothing was written.`,
      );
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
