import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  isDevMode,
} from '@angular/core';
import { Tooltip } from './tooltip';
import { type ButtonSize, type ButtonVariant, buttonClasses, iconOnlyProblem } from './variants';

/**
 * Busy hides the label and icons in place (same box, so the width stays) and shows the spinner.
 */
const BUSY = 'cursor-progress text-transparent! [&>*:not(.arkaa-spinner)]:invisible';
const FILLED = new Set<ButtonVariant>(['primary', 'danger']);

/**
 * The one button of Arkaa screens: `<button arkaaButton variant="secondary">Cancel</button>`.
 * Icon-only buttons take `iconOnly` and `label`; the label becomes the accessible name and tooltip.
 * `busy` keeps the button's width, shows a 14 px spinner and ignores further clicks until it ends.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'button[arkaaButton], a[arkaaButton]',
  hostDirectives: [Tooltip],
  host: {
    '[class]': 'classes()',
    '[attr.aria-label]': 'iconOnly() ? label() : null',
    '[attr.aria-busy]': 'busy() || null',
  },
  template: `
    <ng-content />
    @if (busy()) {
      <span
        class="arkaa-spinner absolute inset-0 flex items-center justify-center"
        [class]="spinnerColour()"
        aria-hidden="true"
      >
        <svg
          class="size-3.5 animate-spin motion-reduce:animate-none [.arkaa-reduced-motion_&]:animate-none"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          focusable="false"
        >
          <circle cx="8" cy="8" r="6" opacity="0.3" />
          <path d="M14 8a6 6 0 0 0-6-6" stroke-linecap="round" />
        </svg>
      </span>
    }
  `,
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('default');
  readonly iconOnly = input(false);
  readonly label = input<string>();
  readonly busy = input(false);
  private justClicked = false;

  protected readonly classes = computed(() => {
    const problem = iconOnlyProblem(this.iconOnly(), this.label());
    if (problem && isDevMode()) console.error(problem);
    const busy = this.busy() ? ` ${BUSY}` : '';
    return buttonClasses(this.variant(), this.size(), this.iconOnly()) + busy;
  });
  protected readonly spinnerColour = computed(() =>
    FILLED.has(this.variant()) ? 'text-primary-contrast' : 'text-text',
  );

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef, { optional: true })?.nativeElement;
    // Capture on the button itself runs before the screen's own click handlers, so a busy
    // button never starts its action twice.
    element?.addEventListener?.('click', (event) => this.ignoreWhileBusy(event), { capture: true });
    const tooltip = inject(Tooltip, { self: true, optional: true });
    if (tooltip) effect(() => tooltip.useText(this.iconOnly() ? (this.label() ?? null) : null));
  }

  /** Stops a click while busy; returns whether it was stopped. */
  ignoreWhileBusy(event: Event): boolean {
    if (!this.busy() && !this.justClicked) {
      // The screen sets busy in its handler, but the input only changes on the next render: a
      // second click in the same frame is stopped too.
      this.justClicked = true;
      const clear = () => (this.justClicked = false);
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(clear);
      else setTimeout(clear);
      return false;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    return true;
  }
}
