import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  validateWorkflow,
  WorkflowApi,
  WorkflowError,
  type WorkflowIssue,
  type WorkflowVersion,
} from '@arkaa/core';
import {
  Button,
  ConfirmDialog,
  Icon,
  PageHeader,
  StatusChip,
  type StatusTone,
  type TabItem,
  Tabs,
} from '@arkaa/ui';
import { editorIntro, type StepLine, stepLines, VERSION_TEXT } from './editor-view';

interface TestResult {
  passed: boolean;
  issues: WorkflowIssue[];
}

const card = 'rounded-card border border-border bg-surface';
const cardHead = 'flex items-center gap-2 border-b border-border px-4 py-3';

/**
 * HUB-S02 workflow editor per DOC-007 08b/08c: edit the text with line numbers and live checks,
 * test it on sample data (saved as a draft first), publish a tested version after confirmation.
 * The live version never changes until publish (BR-HUB-02).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-workflow-editor',
  imports: [Button, ConfirmDialog, Icon, PageHeader, StatusChip, Tabs],
  template: `
    @if (current(); as v) {
      <arkaa-page-header [title]="title()" [description]="intro()">
        <button
          actions
          arkaaButton
          variant="secondary"
          type="button"
          [disabled]="busy() || retired()"
          (click)="test()"
        >
          Test with sample data
        </button>
        <button
          actions
          arkaaButton
          type="button"
          [disabled]="busy() || !canPublish()"
          (click)="confirming.set(true)"
        >
          {{ publishLabel() }}
        </button>
      </arkaa-page-header>
      <arkaa-tabs label="Workflow views" [tabs]="tabs" [(selected)]="view" />
      <div class="mt-4 grid gap-4 pb-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        @switch (view()) {
          @case ('text') {
            <section [class]="card + ' self-start'">
              <div [class]="cardHead">
                <h2 class="m-0 text-section font-semibold">Workflow text</h2>
                <span class="flex-1"></span>
                <arkaa-status-chip [tone]="problems().length ? 'danger' : 'done'">
                  {{ problemText() }}
                </arkaa-status-chip>
              </div>
              <div class="flex overflow-x-auto font-mono text-body leading-6">
                <pre
                  aria-hidden="true"
                  class="m-0 select-none border-r border-border bg-surface-muted px-3 py-3 text-right text-text-muted"
                  >{{ lineNumbers() }}</pre>
                <textarea
                  aria-label="Workflow text"
                  spellcheck="false"
                  class="min-w-0 flex-1 resize-none border-0 bg-surface-muted px-3 py-3 leading-6 text-text focus-visible:outline-2 focus-visible:outline-primary"
                  [rows]="rows()"
                  [readOnly]="retired()"
                  [value]="text()"
                  (input)="edit($any($event.target).value)"
                ></textarea>
              </div>
              @if (problems().length) {
                <ul class="m-0 grid gap-1 border-t border-border px-4 py-3 text-body text-error">
                  @for (issue of problems(); track $index) {
                    <li>Line {{ issue.line }}: {{ issue.message }}</li>
                  }
                </ul>
              }
            </section>
          }
          @case ('steps') {
            <section [class]="card">
              <div [class]="cardHead"><h2 class="m-0 text-section font-semibold">Steps</h2></div>
              <ol class="m-0 grid list-none gap-3 p-4">
                @for (step of steps(); track $index; let i = $index) {
                  <li class="flex gap-3">
                    <span
                      class="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-caption font-semibold text-accent-text"
                      >{{ i + 1 }}</span
                    >
                    <div>
                      <b>{{ step.title }}</b><br /><small class="text-text-muted">{{
                        step.detail
                      }}</small>
                    </div>
                  </li>
                }
              </ol>
            </section>
          }
          @case ('versions') {
            <section [class]="card">
              <div [class]="cardHead"><h2 class="m-0 text-section font-semibold">Versions</h2></div>
              <ul class="m-0 grid list-none gap-2 p-4">
                @for (item of versionRows(); track item.version) {
                  <li class="flex items-center gap-3">
                    <span class="font-medium">Version {{ item.version }}</span>
                    <arkaa-status-chip [tone]="item.tone">{{ item.text }}</arkaa-status-chip>
                  </li>
                }
              </ul>
            </section>
          }
        }
        <aside class="grid content-start gap-4">
          @if (view() !== 'steps') {
            <section [class]="card" aria-labelledby="wf-steps">
              <div [class]="cardHead">
                <h2 id="wf-steps" class="m-0 text-section font-semibold">Steps</h2>
              </div>
              <ol class="m-0 grid list-none gap-3 p-4">
                @for (step of steps(); track $index; let i = $index) {
                  <li class="flex gap-3">
                    <span
                      class="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-caption font-semibold text-accent-text"
                      >{{ i + 1 }}</span
                    >
                    <div>
                      <b>{{ step.title }}</b><br /><small class="text-text-muted">{{
                        step.detail
                      }}</small>
                    </div>
                  </li>
                }
              </ol>
            </section>
          }
          <section [class]="card" aria-labelledby="wf-test">
            <div [class]="cardHead">
              <h2 id="wf-test" class="m-0 text-section font-semibold">Test result</h2>
            </div>
            <div class="grid gap-3 p-4" aria-live="polite">
              @if (result(); as r) {
                @if (r.passed) {
                  <p class="m-0 text-body text-text-muted">
                    Sample request checked step by step. Nothing was saved to any record and no one
                    was notified.
                  </p>
                  <ol class="m-0 grid list-none gap-3 p-0">
                    @for (step of testedSteps(); track $index) {
                      <li class="flex gap-3">
                        <span
                          class="grid size-6 shrink-0 place-items-center rounded-full bg-status-done text-status-done-text"
                        >
                          <arkaa-icon name="check" [size]="16" />
                        </span>
                        <div>
                          <b>{{ step.title }}</b><br /><small class="text-text-muted">{{
                            step.detail
                          }}</small>
                        </div>
                      </li>
                    }
                  </ol>
                } @else {
                  <p class="m-0 text-body text-error">
                    The test found {{ r.issues.length }}
                    {{ r.issues.length === 1 ? 'problem' : 'problems' }}; the draft cannot be
                    published yet.
                  </p>
                  <ul class="m-0 grid gap-1 pl-4 text-body">
                    @for (issue of r.issues; track $index) {
                      <li>Line {{ issue.line }}: {{ issue.message }}</li>
                    }
                  </ul>
                }
              } @else {
                <p class="m-0 text-body text-text-muted">
                  Not tested yet. Test with sample data before you publish.
                </p>
              }
            </div>
          </section>
        </aside>
      </div>
      <div
        class="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface px-4 py-3"
      >
        <p class="m-0 mr-auto text-caption text-text-muted" role="status">{{ message() }}</p>
        <button
          arkaaButton
          variant="secondary"
          type="button"
          [disabled]="busy() || !dirty()"
          (click)="discard()"
        >
          Discard changes
        </button>
        @if (dirty()) {
          <button
            arkaaButton
            variant="secondary"
            type="button"
            [disabled]="busy()"
            (click)="save()"
          >
            Save draft
          </button>
        }
        <button
          arkaaButton
          type="button"
          [disabled]="busy() || !canPublish()"
          (click)="confirming.set(true)"
        >
          {{ publishLabel() }}
        </button>
      </div>
      <arkaa-confirm-dialog
        [title]="publishLabel() + '?'"
        [message]="confirmText()"
        [confirmLabel]="publishLabel()"
        [(open)]="confirming"
        (confirmed)="publish()"
      />
    } @else {
      <p role="alert" class="p-6">{{ message() || 'Loading…' }}</p>
    }
  `,
})
export class WorkflowEditor {
  private readonly api = inject(WorkflowApi);
  protected readonly id = signal(inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '');
  protected readonly card = card;
  protected readonly cardHead = cardHead;
  protected readonly tabs: TabItem[] = [
    { id: 'steps', label: 'Steps' },
    { id: 'text', label: 'Text' },
    { id: 'versions', label: 'Versions' },
  ];
  protected readonly view = signal('text');
  protected readonly current = signal<WorkflowVersion | null>(null);
  protected readonly versions = signal<WorkflowVersion[]>([]);
  protected readonly title = signal('');
  protected readonly text = signal('');
  protected readonly result = signal<TestResult | null>(null);
  protected readonly message = signal('');
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);

  protected readonly dirty = computed(() => this.text() !== this.current()?.text);
  protected readonly retired = computed(() => this.current()?.status === 'RETIRED');
  protected readonly problems = computed(() => validateWorkflow(this.text()));
  protected readonly problemText = computed(() => {
    const n = this.problems().length;
    return n ? `${n} ${n === 1 ? 'problem' : 'problems'}` : 'No problems found';
  });
  protected readonly lineNumbers = computed(() =>
    this.text()
      .split('\n')
      .map((_, i) => i + 1)
      .join('\n'),
  );
  protected readonly rows = computed(() => Math.max(12, this.text().split('\n').length));
  protected readonly steps = computed<StepLine[]>(() => stepLines(this.text()));
  protected readonly testedSteps = computed(() => stepLines(this.current()?.text ?? ''));
  protected readonly versionRows = computed(() =>
    this.versions().map((v) => ({
      version: v.version,
      text: VERSION_TEXT[v.status],
      tone: (v.status === 'PUBLISHED'
        ? 'done'
        : v.status === 'TESTED'
          ? 'waiting'
          : 'neutral') as StatusTone,
    })),
  );
  protected readonly liveVersion = computed(
    () => this.versions().find((v) => v.status === 'PUBLISHED')?.version ?? null,
  );
  protected readonly intro = computed(() => {
    const v = this.current();
    return v ? editorIntro(v, this.liveVersion()) : '';
  });
  /** Text whose preview test passed; it is stored only when it is published. */
  protected readonly previewed = signal<string | null>(null);
  /** A stored TESTED version without edits, or text whose preview test passed (BR-HUB-02). */
  protected readonly canPublish = computed(
    () =>
      (this.current()?.status === 'TESTED' && !this.dirty()) ||
      (!this.retired() && this.previewed() === this.text()),
  );
  protected readonly publishLabel = computed(() => {
    const v = this.current();
    if (!v) return 'Publish';
    return `Publish version ${v.status === 'PUBLISHED' || this.dirty() ? this.versions().length + 1 : v.version}`;
  });
  protected readonly confirmText = computed(() => {
    const live = this.liveVersion();
    return live
      ? `New requests will follow this version instead of version ${live}. Runs already started finish on the version they started with.`
      : 'New requests will follow this version. Nothing that already happened changes.';
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [version, all] = await Promise.all([this.api.getVersion(this.id()), this.api.list()]);
      this.title.set(all.find((w) => w.id === this.id())?.name ?? 'Workflow');
      await this.loadVersions(version.version);
      this.show(version);
      if (version.status === 'TESTED') this.result.set({ passed: true, issues: [] });
    } catch (error) {
      this.message.set(error instanceof WorkflowError ? error.message : 'Could not load.');
    }
  }

  private async loadVersions(latest: number): Promise<void> {
    const numbers = Array.from({ length: latest }, (_, i) => i + 1);
    const versions = await Promise.all(numbers.map((n) => this.api.getVersion(this.id(), n)));
    this.versions.set(versions.reverse());
  }

  protected edit(value: string): void {
    this.text.set(value);
    this.result.set(null);
  }

  protected discard(): void {
    this.text.set(this.current()!.text);
    this.message.set('Changes discarded.');
  }

  protected async save(): Promise<void> {
    await this.run(async () => {
      await this.saveDraft();
      this.message.set(`Draft of version ${this.current()!.version} saved.`);
    });
  }

  /**
   * Test with sample data (DOC-007 08b): side-effect free. Unsaved or live text is checked as a
   * preview and nothing is stored; a saved draft without edits is tested in place.
   */
  protected async test(): Promise<void> {
    await this.run(async () => {
      const v = this.current()!;
      if (v.status === 'TESTED' && !this.dirty()) {
        this.result.set({ passed: true, issues: [] });
        this.message.set(`Version ${v.version} is tested and ready to publish.`);
        return;
      }
      if (v.status === 'DRAFT' && !this.dirty()) {
        const { version, issues } = await this.api.test(this.id(), v.version);
        this.show(version);
        await this.loadVersions(version.version);
        this.result.set({ passed: !issues.length, issues });
        this.message.set(issues.length ? 'The test found problems.' : 'Test passed.');
        return;
      }
      const text = this.text();
      const issues = await this.api.validate(text);
      this.result.set({ passed: !issues.length, issues });
      this.previewed.set(issues.length ? null : text);
      this.message.set(
        issues.length
          ? 'The test found problems. Nothing was saved.'
          : 'Test passed. Nothing was saved.',
      );
    });
  }

  /** Publishing stores tested text: a previewed edit becomes a draft, is tested, then published. */
  protected async publish(): Promise<void> {
    if (!this.canPublish()) {
      this.message.set('Test with sample data before you publish.');
      return;
    }
    await this.run(async () => {
      try {
        if (this.current()!.status !== 'TESTED' || this.dirty()) {
          await this.saveDraft();
          const { version, issues } = await this.api.test(this.id(), this.current()!.version);
          this.show(version);
          if (issues.length) {
            this.result.set({ passed: false, issues });
            this.message.set('The test found problems; nothing was published.');
            return;
          }
        }
        const version = await this.api.publish(this.id(), this.current()!.version);
        this.show(version);
        await this.loadVersions(version.version);
        this.message.set(`Version ${version.version} is live.`);
      } catch (error) {
        this.message.set(error instanceof WorkflowError ? error.message : 'Could not publish.');
      }
    });
  }

  private async saveDraft(): Promise<void> {
    const draft = await this.api.saveDraft(this.id(), this.text());
    this.show(draft);
    await this.loadVersions(draft.version);
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await work();
    } finally {
      this.busy.set(false);
    }
  }

  private show(version: WorkflowVersion): void {
    this.current.set(version);
    this.text.set(version.text);
  }
}
