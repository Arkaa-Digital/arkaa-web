import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PatientDirectoryApi, type PatientSummary } from '@arkaa/core';
import { PageHeader, Tabs } from '@arkaa/ui';
import { PatientBanner } from './patient-banner';
import { patientDetails } from './patient-details';

/**
 * PAT-S01 patient details per DOC-007 12c: identity and contact with the mobile number masked, and
 * clinical flags, under the shared patient banner (PAT-S02, 12f). Restricted records are not returned and show as not found.
 */
@Component({
  selector: 'arkaa-patient-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, PatientBanner, Tabs],
  template: `
    @if (loaded()) {
      @if (details(); as d) {
        <arkaa-page-header [title]="d.name" [crumbs]="crumbs()" />
        @if (patient(); as p) {
          <arkaa-patient-banner [patient]="p" />
        }
        <arkaa-tabs label="Patient record" [tabs]="tabs" selected="details" />
        <div class="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
          <section class="rounded-card border border-border bg-surface">
            <h2 class="m-0 border-b border-border px-4 py-3 text-section font-semibold">
              Identity and contact
            </h2>
            <dl class="m-0 grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
              @for (item of d.identity; track item.label) {
                <div>
                  <dt class="text-caption text-text-muted">{{ item.label }}</dt>
                  <dd class="m-0 text-body">{{ item.value }}</dd>
                </div>
              }
            </dl>
          </section>
          <section class="rounded-card border border-border bg-surface">
            <h2 class="m-0 border-b border-border px-4 py-3 text-section font-semibold">
              Clinical flags
            </h2>
            <dl class="m-0 grid gap-y-4 p-4">
              @for (item of d.clinical; track item.label) {
                <div>
                  <dt class="text-caption text-text-muted">{{ item.label }}</dt>
                  <dd class="m-0 text-body">{{ item.value }}</dd>
                </div>
              }
            </dl>
            <p class="m-0 px-4 pb-4 text-caption text-text-muted">
              Identity numbers are always shown masked; the full number is never displayed or sent
              to the browser.
            </p>
          </section>
        </div>
      } @else {
        <arkaa-page-header
          title="Patient not found"
          description="This patient does not exist or is not listed for your role."
          [crumbs]="notFoundCrumbs"
        />
      }
    }
  `,
})
export class PatientDetailsPage {
  private readonly api = inject(PatientDirectoryApi);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly patient = signal<PatientSummary | null>(null);
  protected readonly loaded = signal(false);
  protected readonly details = computed(() => {
    const p = this.patient();
    return p ? patientDetails(p) : null;
  });
  /** Visits, documents, bills and history arrive with their own stories. */
  protected readonly tabs = [{ id: 'details', label: 'Details' }];
  protected readonly notFoundCrumbs = [
    { label: 'Home', link: '/' },
    { label: 'Patients', link: '/patients' },
  ];
  protected readonly crumbs = computed(() => [
    ...this.notFoundCrumbs,
    { label: this.details()?.name ?? '' },
  ]);

  constructor() {
    void this.api.get(this.id).then((p) => {
      this.patient.set(p);
      this.loaded.set(true);
    });
  }
}
