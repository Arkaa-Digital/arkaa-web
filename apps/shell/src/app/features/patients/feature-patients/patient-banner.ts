import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { PatientSummary } from '@arkaa/core';
import { Avatar, StatusChip, type StatusTone } from '@arkaa/ui';
import { patientName } from './patient-details';
import { ageSexText, bloodGroupText, maskMobile } from './patients-view';

export interface BannerItem {
  label: string;
  value: string;
}

export interface BannerFlag {
  label: string;
  tone: StatusTone;
}

/** What a screen adds to the banner when it has it (OPD, billing, pharmacy). */
export interface BannerContext {
  encounter?: string;
  payer?: string;
}

export interface PatientBannerView {
  name: string;
  uhid: string;
  items: BannerItem[];
  flags: BannerFlag[];
}

/**
 * PAT-S02 per DOC-007 12f. The mobile number is masked; only the allergy and emergency flags are
 * shown (restricted flags are never sent to the browser); age is marked estimated without a date of
 * birth.
 */
export function patientBanner(
  p: PatientSummary,
  context: BannerContext = {},
  now = new Date(),
): PatientBannerView {
  const [age, sex] = ageSexText(p, now).split(' / ');
  const estimated = p.dateOfBirth === null && p.ageYears !== null ? ' (est.)' : '';
  const items: BannerItem[] = [
    { label: 'Age / Sex', value: `${age}${estimated} / ${sex}` },
    { label: 'Mobile', value: maskMobile(p.primaryMobile) },
    { label: 'Blood group', value: bloodGroupText(p.bloodGroup) },
  ];
  if (context.encounter) items.push({ label: 'Encounter', value: context.encounter });
  if (context.payer) items.push({ label: 'Payer', value: context.payer });
  const flags: BannerFlag[] = [];
  if (p.allergy) flags.push({ label: 'Allergy recorded', tone: 'danger' });
  if (p.emergency) flags.push({ label: 'Emergency', tone: 'waiting' });
  return { name: patientName(p), uhid: p.uhid, items, flags };
}

/** Shared patient banner (PAT-S02) built from libs/ui components. */
@Component({
  selector: 'arkaa-patient-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar, StatusChip],
  template: `
    @let b = view();
    <section
      class="mb-4 flex flex-wrap items-center gap-4 rounded-card border border-border bg-surface px-4 py-3"
      [attr.aria-label]="'Patient ' + b.name"
    >
      <arkaa-avatar [name]="b.name" />
      <div class="grid min-w-40">
        <b class="text-lg">{{ b.name }}</b>
        <span class="text-caption text-text-muted">UHID {{ b.uhid }}</span>
      </div>
      <dl class="m-0 flex flex-wrap gap-6">
        @for (item of b.items; track item.label) {
          <div>
            <dt class="text-caption text-text-muted">{{ item.label }}</dt>
            <dd class="m-0 font-semibold">{{ item.value }}</dd>
          </div>
        }
      </dl>
      @if (b.flags.length) {
        <div class="ml-auto flex flex-wrap gap-1.5" aria-label="Flags">
          @for (flag of b.flags; track flag.label) {
            <arkaa-status-chip [tone]="flag.tone">{{ flag.label }}</arkaa-status-chip>
          }
        </div>
      }
    </section>
  `,
})
export class PatientBanner {
  readonly patient = input.required<PatientSummary>();
  readonly context = input<BannerContext>({});
  protected readonly view = computed(() => patientBanner(this.patient(), this.context()));
}
