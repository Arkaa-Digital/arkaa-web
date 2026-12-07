import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  type OnDestroy,
  signal,
} from '@angular/core';
import {
  type ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { checkFile, type FileLimits } from './rules';

export interface DocumentRow {
  documentName: string;
  documentType: string;
  documentNumber: string;
  file: File | null;
}

export interface Option {
  code: string;
  label: string;
}

let nextId = 0;

/** Repeating document rows: name, type, number and one file each (registration "Supporting Documents"). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-file-repeater',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FileRepeater), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => FileRepeater), multi: true },
  ],
  template: `
    <fieldset class="grid gap-2" [disabled]="disabled()">
      <legend class="text-caption font-medium">{{ label() }}</legend>
      @for (row of rows(); track keys()[i]; let i = $index) {
        <div
          class="grid gap-2 rounded border border-border p-2 sm:grid-cols-4"
          role="group"
          [attr.aria-label]="'Document ' + (i + 1)"
        >
          <label class="grid gap-1 text-caption">
            Document name
            <input
              class="min-h-10 rounded border border-border bg-surface px-2"
              [value]="row.documentName"
              (input)="patch(i, { documentName: $any($event.target).value })"
            />
          </label>
          <label class="grid gap-1 text-caption">
            Document type
            <select
              class="min-h-10 rounded border border-border bg-surface px-2"
              (change)="patch(i, { documentType: $any($event.target).value })"
            >
              @for (option of types(); track option.code) {
                <option [value]="option.code" [selected]="option.code === row.documentType">
                  {{ option.label }}
                </option>
              }
            </select>
          </label>
          <label class="grid gap-1 text-caption">
            Document number
            <input
              class="min-h-10 rounded border border-border bg-surface px-2"
              [value]="row.documentNumber"
              (input)="patch(i, { documentNumber: $any($event.target).value })"
            />
          </label>
          <div class="grid gap-1 text-caption">
            <label [for]="id + '-file-' + i">File</label>
            <input
              type="file"
              [id]="id + '-file-' + i"
              [accept]="accept()"
              (change)="choose(i, $any($event.target))"
            />
            @if (files()[i]; as file) {
              <span
                >{{ file.name }} · {{ file.kb }} KB ·
                <a [href]="file.preview" target="_blank" rel="noopener">Preview</a></span
              >
            }
          </div>
          <button
            type="button"
            class="min-h-10 justify-self-start px-3 text-error"
            (click)="remove(i)"
            [attr.aria-label]="'Remove document ' + (i + 1)"
          >
            Remove
          </button>
        </div>
      }
      <button type="button" class="min-h-10 justify-self-start px-3 text-primary" (click)="add()">
        Add document
      </button>
      @if (error()) {
        <p role="alert" class="text-caption text-error">{{ error() }}</p>
      }
    </fieldset>
  `,
})
export class FileRepeater implements ControlValueAccessor, Validator, OnDestroy {
  readonly label = input('Supporting documents');
  readonly types = input<Option[]>([{ code: 'OTHER', label: 'Other' }]);
  readonly limits = input<FileLimits>({
    types: ['application/pdf', 'image/jpeg', 'image/png'],
    maxBytes: 2 * 1024 * 1024,
  });

  protected readonly id = `arkaa-files-${nextId++}`;
  protected readonly rows = signal<DocumentRow[]>([]);
  /** Stable row identities so typing does not recreate the row (and lose focus). */
  protected readonly keys = signal<number[]>([]);
  private nextKey = 0;
  protected readonly error = signal('');
  protected readonly disabled = signal(false);
  protected readonly previews = new Map<File, string>();
  protected readonly accept = computed(() => this.limits().types.join(','));
  /** Per row: the chosen file's name, size in KB and preview URL (no template method calls, §3.2). */
  protected readonly files = computed(() =>
    this.rows().map((row) =>
      row.file
        ? {
            name: row.file.name,
            kb: Math.ceil(row.file.size / 1024),
            preview: this.previews.get(row.file),
          }
        : null,
    ),
  );

  private onChange: (rows: DocumentRow[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected add() {
    const type = this.types()[0]?.code ?? 'OTHER';
    this.keys.update((keys) => [...keys, this.nextKey++]);
    this.update([
      ...this.rows(),
      { documentName: '', documentType: type, documentNumber: '', file: null },
    ]);
  }

  protected remove(index: number) {
    this.release(this.rows()[index]?.file ?? null);
    this.keys.update((keys) => keys.filter((_, i) => i !== index));
    this.update(this.rows().filter((_, i) => i !== index));
  }

  protected patch(index: number, change: Partial<DocumentRow>) {
    this.update(this.rows().map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected choose(index: number, element: HTMLInputElement) {
    const file = element.files?.[0];
    if (!file) return;
    const problem = checkFile(file, this.limits());
    this.error.set(problem ?? '');
    if (problem) {
      element.value = '';
      return;
    }
    this.release(this.rows()[index]?.file ?? null);
    this.previews.set(file, URL.createObjectURL(file));
    this.patch(index, { file });
    this.onTouched();
  }

  private release(file: File | null) {
    const url = file && this.previews.get(file);
    if (url) URL.revokeObjectURL(url);
    if (file) this.previews.delete(file);
  }

  private update(rows: DocumentRow[]) {
    this.rows.set(rows);
    this.onChange(rows);
  }

  ngOnDestroy(): void {
    this.previews.forEach((url) => URL.revokeObjectURL(url));
  }
  writeValue(rows: DocumentRow[] | null): void {
    const next = rows ?? [];
    if (next.length !== this.keys().length) {
      this.keys.set(next.map(() => this.nextKey++));
    }
    this.rows.set(next);
  }
  registerOnChange(fn: (rows: DocumentRow[]) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
  validate(): ValidationErrors | null {
    const incomplete = this.rows().some((row) => !row.documentName.trim() || !row.file);
    return incomplete ? { documents: 'Each document needs a name and a file' } : null;
  }
}
