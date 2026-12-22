import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface FilterChip {
  id: string;
  label: string;
  count?: number;
}

/** Single-choice quick filters with counts ("All 240", "Active 228", "Locked 3"). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-filter-chips',
  template: `
    <div role="group" class="flex flex-wrap gap-2" [attr.aria-label]="label()">
      @for (chip of chips(); track chip.id) {
        <button
          type="button"
          class="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-dense font-medium focus-visible:outline-2 focus-visible:outline-primary"
          [class.border-primary]="chip.id === selected()"
          [class.bg-accent-soft]="chip.id === selected()"
          [class.text-accent-text]="chip.id === selected()"
          [class.border-border-strong]="chip.id !== selected()"
          [class.bg-surface]="chip.id !== selected()"
          [class.text-text]="chip.id !== selected()"
          [attr.aria-pressed]="chip.id === selected()"
          (click)="selected.set(chip.id)"
        >
          {{ chip.label }}
          @if (chip.count !== undefined) {
            <span class="tabular-nums text-text-muted">{{ chip.count }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class FilterChips {
  readonly chips = input.required<FilterChip[]>();
  readonly label = input.required<string>();
  readonly selected = model.required<string>();
}
