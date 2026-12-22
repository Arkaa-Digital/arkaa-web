import { ChangeDetectionStrategy, Component, computed, input, isDevMode } from '@angular/core';
import { type ButtonSize, type ButtonVariant, buttonClasses, iconOnlyProblem } from './variants';

/**
 * The one button of Arkaa screens: `<button arkaaButton variant="secondary">Cancel</button>`.
 * Icon-only buttons take `iconOnly` and `label`; the label becomes the accessible name and tooltip.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'button[arkaaButton], a[arkaaButton]',
  host: {
    '[class]': 'classes()',
    '[attr.aria-label]': 'iconOnly() ? label() : null',
    '[attr.title]': 'iconOnly() ? label() : null',
  },
  template: `<ng-content />`,
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('default');
  readonly iconOnly = input(false);
  readonly label = input<string>();

  protected readonly classes = computed(() => {
    const problem = iconOnlyProblem(this.iconOnly(), this.label());
    if (problem && isDevMode()) console.error(problem);
    return buttonClasses(this.variant(), this.size(), this.iconOnly());
  });
}
