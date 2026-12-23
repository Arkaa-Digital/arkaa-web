import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WorkflowApi, WorkflowError, type WorkflowIssue, type WorkflowVersion } from '@arkaa/core';

const button = 'min-h-10 rounded border border-border px-3 disabled:opacity-50';

/** HUB-S02 text editor: validate with line numbers, save a new DRAFT, publish a TESTED version. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-workflow-editor',
  template: `
    <section class="grid max-w-4xl gap-4 p-6">
      @if (current(); as v) {
        <h1 class="text-page font-semibold">{{ title() }}</h1>
        <p>Version {{ v.version }} · {{ v.status }}</p>
        @if (readOnly()) {
          <p>
            Published versions are read-only.
            <button type="button" [class]="button" (click)="readOnly.set(false)">
              Edit as new draft
            </button>
          </p>
        }
        <textarea
          aria-label="Definition"
          rows="18"
          class="rounded border border-border bg-surface p-2 font-mono"
          [readOnly]="readOnly()"
          [value]="text()"
          (input)="text.set($any($event.target).value)"
        ></textarea>
        <div class="flex gap-2">
          <button type="button" [class]="button" (click)="validate()">Validate</button>
          <button type="button" [class]="button" [disabled]="readOnly()" (click)="save()">
            Save draft
          </button>
          <button type="button" [class]="button" [disabled]="!canTest()" (click)="test()">
            Run test
          </button>
          <button type="button" [class]="button" [disabled]="!canPublish()" (click)="publish()">
            Publish
          </button>
        </div>
        @if (issues().length) {
          <ul role="alert" class="text-error">
            @for (issue of issues(); track $index) {
              <li>Line {{ issue.line }}: {{ issue.message }}</li>
            }
          </ul>
        }
        @if (message()) {
          <p role="status">{{ message() }}</p>
        }
      } @else {
        <p role="alert">{{ message() || 'Loading…' }}</p>
      }
    </section>
  `,
})
export class WorkflowEditor {
  private readonly api = inject(WorkflowApi);
  protected readonly id = signal(inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '');
  protected readonly button = button;
  protected readonly current = signal<WorkflowVersion | null>(null);
  protected readonly title = signal('');
  protected readonly text = signal('');
  /** Publish acts on the stored version, so unsaved edits disable it. */
  protected readonly canPublish = computed(
    () => this.current()?.status === 'TESTED' && this.text() === this.current()?.text,
  );
  /** A test runs on a saved DRAFT version. */
  protected readonly canTest = computed(
    () => this.current()?.status === 'DRAFT' && this.text() === this.current()?.text,
  );
  protected readonly readOnly = signal(false);
  protected readonly issues = signal<WorkflowIssue[]>([]);
  protected readonly message = signal('');

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [version, all] = await Promise.all([this.api.getVersion(this.id()), this.api.list()]);
      this.title.set(all.find((w) => w.id === this.id())?.name ?? this.id());
      this.show(version);
    } catch (error) {
      this.message.set(error instanceof WorkflowError ? error.message : 'Could not load.');
    }
  }

  protected async validate(): Promise<void> {
    const issues = await this.api.validate(this.text());
    this.issues.set(issues);
    this.message.set(issues.length ? '' : 'No problems found.');
  }

  protected async save(): Promise<void> {
    this.show(await this.api.saveDraft(this.id(), this.text()));
    this.message.set(`Saved as DRAFT version ${this.current()?.version}.`);
  }

  protected async test(): Promise<void> {
    const { version, issues } = await this.api.test(this.id(), this.current()!.version);
    this.show(version);
    this.issues.set(issues);
    this.message.set(
      issues.length ? 'Test failed; the version stays DRAFT.' : 'Test passed: TESTED.',
    );
  }

  protected async publish(): Promise<void> {
    try {
      this.show(await this.api.publish(this.id(), this.current()!.version));
      this.message.set('Published.');
    } catch (error) {
      this.message.set(error instanceof WorkflowError ? error.message : 'Could not publish.');
    }
  }

  private show(version: WorkflowVersion): void {
    this.current.set(version);
    this.text.set(version.text);
    this.readOnly.set(version.status === 'PUBLISHED' || version.status === 'RETIRED');
    this.issues.set([]);
  }
}
