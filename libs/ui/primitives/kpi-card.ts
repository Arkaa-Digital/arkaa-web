import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { kpiTrend } from './variants';

/** KPI card: label, formatted value and the change from the previous period in words. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-kpi-card',
  template: `
    <section class="grid gap-1 rounded-card border border-border bg-surface p-4">
      <h3 class="m-0 text-caption font-medium text-text-muted">{{ label() }}</h3>
      <p class="m-0 text-page font-semibold tabular-nums" [class.text-error]="tone() === 'error'">
        {{ value() }}
      </p>
      @if (trend(); as change) {
        <p
          class="m-0 text-caption"
          [class.text-success]="change.trend === 'up'"
          [class.text-error]="change.trend === 'down'"
          [class.text-text-muted]="change.trend === 'flat'"
        >
          <span aria-hidden="true">{{ arrows[change.trend] }}</span> {{ change.text }}
        </p>
      }
    </section>
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  /** Already formatted for display (for example "₹1,23,456" or "42"). */
  readonly value = input.required<string>();
  /** "error" shows the value in the error colour, for counts of problems (DOC-007 12d). */
  readonly tone = input<'default' | 'error'>('default');
  readonly current = input<number>();
  readonly previous = input<number | null>();
  protected readonly arrows = { up: '▲', down: '▼', flat: '■' } as const;
  protected readonly trend = computed(() => {
    const current = this.current();
    return current === undefined ? null : kpiTrend(current, this.previous());
  });
}
