import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  checkReprint,
  REASON_LABELS,
  REASON_TEXT_MAX,
  type PatientDocument,
  type PatientDocumentErrorCode,
  type PatientDocumentReason,
  type PatientDocumentRequest,
  type PatientDocumentType,
} from '@arkaa/core';
import { Button, Dialog, Field, FieldInput } from '@arkaa/ui';
import { documentErrorText, reprintPrompt } from './reprint-document';

let nextId = 0;

/**
 * Reprint of the registration card or slip (PAT-102, DOC-007 12h). A reason is required and Other
 * needs a description; the request is only sent when the reprint rule allows it (AC-PAT1-04).
 */
@Component({
  selector: 'arkaa-reprint-document-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Dialog, Field, FieldInput],
  template: `
    <arkaa-dialog [title]="prompt().title" [(open)]="open" (closed)="reset()">
      <div class="grid max-w-[560px] gap-4 p-4">
        <p class="m-0 text-body">{{ prompt().summary }}</p>
        <fieldset class="m-0 grid gap-2 border-0 p-0">
          <legend class="mb-1 p-0 text-caption font-medium text-text">
            Reason <span aria-hidden="true" class="text-error">*</span>
          </legend>
          @for (code of reasons; track code) {
            <label class="flex items-center gap-2 text-body">
              <input
                type="radio"
                class="size-4 accent-primary"
                [name]="radioName"
                [checked]="reason() === code"
                (change)="reason.set(code)"
              />
              {{ labels[code] }}
            </label>
          }
        </fieldset>
        <arkaa-field
          label="Describe the reason"
          [required]="reason() === 'OTHER'"
          [hint]="'Required for Other; up to ' + max + ' characters'"
        >
          <textarea
            arkaaInput
            rows="3"
            [attr.maxlength]="max"
            [value]="text()"
            (input)="text.set($any($event.target).value)"
          ></textarea>
        </arkaa-field>
        <p class="m-0 text-caption text-text-muted">{{ prompt().note }}</p>
        @if (error(); as message) {
          <p class="m-0 text-caption text-error" role="alert">{{ message }}</p>
        }
      </div>
      <ng-container dialog-actions>
        <button arkaaButton variant="secondary" type="button" (click)="open.set(false)">
          Cancel
        </button>
        <button arkaaButton type="button" [disabled]="busy()" (click)="submit()">
          {{ prompt().action }}
        </button>
      </ng-container>
    </arkaa-dialog>
  `,
})
export class ReprintDocumentDialog {
  readonly name = input.required<string>();
  readonly uhid = input.required<string>();
  readonly printed = input.required<readonly PatientDocument[]>();
  readonly documentType = input.required<PatientDocumentType>();
  /** Set by the page while the request is on its way. */
  readonly busy = input(false);
  /** Shown under the form when the service refused the request. */
  readonly refusal = input<PatientDocumentErrorCode | null>(null);
  readonly open = model(false);
  readonly confirmed = output<PatientDocumentRequest>();

  protected readonly reasons: PatientDocumentReason[] = ['LOST', 'DAMAGED', 'OTHER'];
  protected readonly labels = REASON_LABELS;
  protected readonly max = REASON_TEXT_MAX;
  protected readonly radioName = `arkaa-reprint-reason-${nextId++}`;
  protected readonly reason = signal<PatientDocumentReason | null>(null);
  protected readonly text = signal('');
  private readonly checked = signal<PatientDocumentErrorCode | null>(null);

  protected readonly prompt = computed(() =>
    reprintPrompt(this.name(), this.uhid(), this.printed(), this.documentType()),
  );
  protected readonly error = computed(() => {
    const code = this.checked() ?? this.refusal();
    return code ? documentErrorText(code) : null;
  });

  protected submit(): void {
    const refusal =
      checkReprint(this.printed(), this.documentType(), this.reason(), this.text()) ??
      (this.reason() ? null : 'reason-required');
    this.checked.set(refusal);
    if (refusal) return;
    this.confirmed.emit({
      documentType: this.documentType(),
      reasonCode: this.reason(),
      reasonText: this.reason() === 'OTHER' ? this.text().trim() : null,
    });
  }

  protected reset(): void {
    this.reason.set(null);
    this.text.set('');
    this.checked.set(null);
  }
}
