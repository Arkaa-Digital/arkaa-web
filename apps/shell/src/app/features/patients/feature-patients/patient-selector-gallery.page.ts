import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { InMemoryPatientDirectory, PatientDirectoryApi } from '@arkaa/core';
import { Button } from '@arkaa/ui';
import { PatientDirectoryStore } from '../data-access';
import type { SelectedPatient } from './patient-selector';
import { PatientSelectorDialog } from './patient-selector.dialog';

/**
 * Component gallery entry for the shared patient selector (PAT-S09) on the in-memory patient
 * directory with synthetic records. OPD, billing and pharmacy open the same dialog.
 */
@Component({
  selector: 'arkaa-patient-selector-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, PatientSelectorDialog],
  // Always the synthetic directory: the gallery is outside sign-in and never reads real patients.
  providers: [
    { provide: PatientDirectoryApi, useFactory: () => new InMemoryPatientDirectory() },
    PatientDirectoryStore,
  ],
  template: `
    <section class="grid gap-4 rounded-card border border-border bg-surface p-6">
      <h2 class="m-0 text-page font-semibold">Patient selector</h2>
      <p class="m-0 text-body text-text-muted">
        Shared lookup used by OPD, billing and pharmacy. Synthetic records only.
      </p>
      <div>
        <button arkaaButton type="button" (click)="open.set(true)">Select patient</button>
      </div>
      @if (picked(); as p) {
        <p role="status" class="m-0 text-body">Selected UHID {{ p.uhid }}, {{ p.name }}</p>
      }
    </section>
    <arkaa-patient-selector
      [(open)]="open"
      facility="Main Hospital"
      [canViewDues]="true"
      [canRegister]="true"
      (selected)="picked.set($event)"
    />
  `,
})
export class PatientSelectorGalleryPage {
  protected readonly open = signal(false);
  protected readonly picked = signal<SelectedPatient | null>(null);
}
