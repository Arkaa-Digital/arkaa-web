import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type StatusTone, statusChipClasses } from './variants';

/** Status shown as tinted text (never colour alone): `<arkaa-status-chip tone="done">Active</arkaa-status-chip>`. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-status-chip',
  template: `<span [class]="classes()"><ng-content /></span>`,
})
export class StatusChip {
  readonly tone = input<StatusTone>('neutral');
  protected readonly classes = computed(() => statusChipClasses(this.tone()));
}
