import { Pipe, type PipeTransform } from '@angular/core';
import { type Bed, type BedState, canSetBedState } from '@arkaa/core';

/** BR-TEN-06 in templates: `bed | canSetBedState: 'BLOCKED'` (pure, so it runs only when the bed changes). */
@Pipe({ name: 'canSetBedState' })
export class CanSetBedStatePipe implements PipeTransform {
  transform(bed: Bed, to: BedState): boolean {
    return canSetBedState(bed.state, to);
  }
}
