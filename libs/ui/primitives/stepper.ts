import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from './icon';

export type StepState = 'done' | 'current' | 'next';

/** State of each step for the current step index; steps before it are done. */
export function stepStates(count: number, current: number): StepState[] {
  return Array.from({ length: count }, (_, i) =>
    i < current ? 'done' : i === current ? 'current' : 'next',
  );
}

/** Numbered steps of a guided task (DOC-007 12d): done steps show a tick, the current one is filled. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-stepper',
  imports: [Icon],
  template: `
    <ol class="m-0 flex list-none flex-wrap gap-2 p-0" [attr.aria-label]="label()">
      @for (step of items(); track step.label; let i = $index) {
        <li
          class="flex items-center gap-2 pr-3 text-dense font-semibold"
          [class.text-text]="step.state === 'current'"
          [class.text-text-muted]="step.state !== 'current'"
          [attr.aria-current]="step.state === 'current' ? 'step' : null"
        >
          <span
            class="inline-grid size-6 place-items-center rounded-full border text-caption"
            [class.border-border-strong]="step.state === 'next'"
            [class.border-accent]="step.state === 'done'"
            [class.bg-accent-soft]="step.state === 'done'"
            [class.text-accent-text]="step.state === 'done'"
            [class.border-primary]="step.state === 'current'"
            [class.bg-primary]="step.state === 'current'"
            [class.text-primary-contrast]="step.state === 'current'"
          >
            @if (step.state === 'done') {
              <arkaa-icon name="check" [size]="14" />
            } @else {
              {{ i + 1 }}
            }
          </span>
          {{ step.label }}
          @if (step.state === 'done') {
            <span class="sr-only">(done)</span>
          }
        </li>
      }
    </ol>
  `,
})
export class Stepper {
  readonly steps = input.required<readonly string[]>();
  /** Zero-based index of the current step. */
  readonly current = input(0);
  readonly label = input('Steps');
  protected readonly items = computed(() => {
    const states = stepStates(this.steps().length, this.current());
    return this.steps().map((label, i) => ({ label, state: states[i] }));
  });
}
