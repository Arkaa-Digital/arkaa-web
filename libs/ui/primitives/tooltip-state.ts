/** Hover delay before a tooltip shows, so passing the pointer over a toolbar shows nothing. */
export const TOOLTIP_HOVER_DELAY_MS = 500;

/** What the tooltip controller does next: show or hide the tooltip, or wait for the delay. */
export type TooltipStep = 'show' | 'hide' | 'wait' | 'none';

/**
 * When a tooltip is shown (standard 04 §4 icon buttons, §5 truncated cells): after a short hover,
 * at once on keyboard focus; hidden on leave, blur, Escape and press. A press keeps it hidden
 * until the pointer leaves, so a clicked button never shows its tooltip over what it opened.
 */
export class TooltipState {
  private shown = false;
  private hovering = false;
  private pressed = false;

  get visible(): boolean {
    return this.shown;
  }

  pointerEnter(): TooltipStep {
    this.hovering = true;
    return this.pressed || this.shown ? 'none' : 'wait';
  }

  /** The hover delay has passed. */
  delayDone(): TooltipStep {
    if (!this.hovering || this.pressed || this.shown) return 'none';
    this.shown = true;
    return 'show';
  }

  pointerLeave(): TooltipStep {
    this.hovering = false;
    this.pressed = false;
    return this.hide();
  }

  /** Focus from the keyboard only (`:focus-visible`); a focus from a click shows nothing. */
  focus(fromKeyboard: boolean): TooltipStep {
    if (!fromKeyboard || this.shown) return 'none';
    this.shown = true;
    return 'show';
  }

  blur(): TooltipStep {
    return this.hide();
  }

  press(): TooltipStep {
    this.pressed = true;
    return this.hide();
  }

  escape(): TooltipStep {
    return this.hide();
  }

  private hide(): TooltipStep {
    if (!this.shown) return 'none';
    this.shown = false;
    return 'hide';
  }
}
