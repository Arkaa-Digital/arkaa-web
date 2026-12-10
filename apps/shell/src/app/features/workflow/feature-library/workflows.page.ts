import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  WorkflowApi,
  WorkflowError,
  type WorkflowIssue,
  type WorkflowStatus,
  type WorkflowSummary,
  type WorkflowTemplate,
  type WorkflowVersion,
} from '@arkaa/core';
import { type Column, DataTable, Drawer, type TableQuery } from '@arkaa/ui';

const button = 'min-h-10 rounded border border-border px-3 disabled:opacity-50';
const option = (code: string) => ({ code, label: code });

/** HUB-S01 Workflow Library: workflows by module and status; clone an Arkaa template. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-workflow-library',
  imports: [DataTable, Drawer],
  template: `
    <section class="grid gap-4 p-6">
      <div class="flex items-center gap-4">
        <h1 class="text-page font-semibold">Workflows</h1>
        <button type="button" [class]="button + ' ml-auto'" (click)="openPipelines()">
          Pipeline editor
        </button>
        <button type="button" [class]="button" (click)="openTemplates()">Clone a template</button>
      </div>
      <arkaa-data-table
        label="Workflows"
        [columns]="columns"
        [source]="source"
        [rowKey]="key"
        [rowLabel]="name"
        [searchTypes]="[{ code: 'name', label: 'Name' }]"
        [filters]="filters"
        (open)="edit($event.id)"
      />
      <arkaa-drawer title="Clone a template" [(open)]="choosing">
        <ul class="grid gap-2">
          @for (t of templates(); track t.code) {
            <li class="flex items-center gap-2">
              {{ t.name }} ({{ t.module }})
              <button type="button" [class]="button + ' ml-auto'" (click)="clone(t)">
                Clone {{ t.name }}
              </button>
            </li>
          }
        </ul>
      </arkaa-drawer>
    </section>
  `,
})
export class WorkflowLibrary {
  private readonly api = inject(WorkflowApi);
  private readonly router = inject(Router);
  protected readonly button = button;
  protected readonly choosing = signal(false);
  protected readonly templates = signal<WorkflowTemplate[]>([]);
  protected readonly key = (row: WorkflowSummary) => row.id;
  protected readonly name = (row: WorkflowSummary) => row.name;
  protected readonly columns: Column<WorkflowSummary>[] = [
    { key: 'name', header: 'Name' },
    { key: 'module', header: 'Module' },
    { key: 'status', header: 'Status' },
    { key: 'version', header: 'Version', numeric: true },
    { key: 'lastRun', header: 'Last run' },
  ];
  protected readonly filters = [
    { key: 'module', label: 'Module', options: ['BIL', 'INV', 'IPD', 'LAB'].map(option) },
    { key: 'status', label: 'Status', options: ['DRAFT', 'TESTED', 'PUBLISHED'].map(option) },
  ];
  protected readonly source = async ({ text, filters }: TableQuery) => {
    const rows = await this.api.list({
      ...(filters['module'] ? { module: filters['module'] } : {}),
      ...(filters['status'] ? { status: filters['status'] as WorkflowStatus } : {}),
    });
    const term = text.trim().toLowerCase();
    return { rows: rows.filter((w) => w.name.toLowerCase().includes(term)), nextCursor: null };
  };

  protected async openTemplates(): Promise<void> {
    this.templates.set(await this.api.templates());
    this.choosing.set(true);
  }

  protected async clone(template: WorkflowTemplate): Promise<void> {
    const copy = await this.api.cloneTemplate(template.code);
    this.choosing.set(false);
    await this.edit(copy.id);
  }

  protected async openPipelines(): Promise<void> {
    await this.router.navigate(['/admin/workflows/pipelines']);
  }

  protected async edit(id: string): Promise<void> {
    await this.router.navigate(['/admin/workflows', id]);
  }
}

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
