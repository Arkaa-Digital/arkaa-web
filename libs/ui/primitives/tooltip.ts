import {
  type OverlayRef,
  createFlexibleConnectedPositionStrategy,
  createOverlayRef,
  createRepositionScrollStrategy,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { TOOLTIP_MOTION } from './motion';
import { TOOLTIP_HOVER_DELAY_MS, TooltipState, type TooltipStep } from './tooltip-state';

let nextId = 0;

/** The tooltip bubble: one line of caption text on the surface, entering with menu motion. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-tooltip-panel',
  template: `<div
    role="tooltip"
    [id]="id()"
    class="pointer-events-none max-w-64 rounded-control border border-border bg-surface px-2 py-1 text-caption text-text shadow-raised"
    [class]="motion"
  >
    {{ text() }}
  </div>`,
})
export class TooltipPanel {
  readonly id = signal('');
  readonly text = signal('');
  protected readonly motion = TOOLTIP_MOTION;
}

/**
 * Tooltip of a control: `<button arkaaTooltip="Export">`. Shown below the control after a short
 * hover and at once on keyboard focus, hidden on leave, blur, Escape and press (standard 04 §9
 * motion). The tooltip describes the control only when its text differs from the accessible name,
 * so a screen reader never hears the label twice. Icon-only `arkaaButton`s carry one by default.
 */
@Directive({
  selector: '[arkaaTooltip]',
  host: {
    '(mouseenter)': 'run(state.pointerEnter())',
    '(mouseleave)': 'run(state.pointerLeave())',
    '(focusin)': 'run(state.focus(fromKeyboard($event)))',
    '(focusout)': 'run(state.blur())',
    '(pointerdown)': 'run(state.press())',
    '[attr.aria-describedby]': 'describedBy()',
  },
})
export class Tooltip {
  readonly arkaaTooltip = input<string | null | undefined>(undefined);
  /**
   * Shows the control's own text, and only while it is cut off with an ellipsis: one-line grid
   * cells (standard 04 §5). The text is already in the page, so it describes nothing.
   */
  readonly arkaaTooltipOverflow = input(false);
  /** Text set by a host component (the icon-only button's label) when no input is given. */
  private readonly fallback = signal<string | null>(null);
  protected readonly state = new TooltipState();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly id = `arkaa-tooltip-${nextId++}`;
  private readonly shown = signal(false);
  private overlay: OverlayRef | null = null;
  private panel: TooltipPanel | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Escape anywhere hides a shown tooltip, also one opened by hover (WCAG 2.2 SC 1.4.13). */
  private readonly escapeAnywhere = (event: KeyboardEvent) => {
    if (event.key === 'Escape') this.run(this.state.escape());
  };

  protected readonly text = computed(() => (this.arkaaTooltip() ?? this.fallback() ?? '').trim());
  protected readonly describedBy = computed(() => {
    if (!this.shown() || this.arkaaTooltipOverflow()) return null;
    const name = this.host.nativeElement.getAttribute?.('aria-label')?.trim();
    return name === this.text() ? null : this.id;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detach());
    // A label that changes while shown (an icon button's state) changes the bubble too.
    effect(() => {
      const text = this.text();
      if (this.shown() && !this.arkaaTooltipOverflow()) untracked(() => this.panel?.text.set(text));
    });
  }

  /** Used by host components, e.g. `arkaaButton` with `iconOnly` shows its label. */
  useText(text: string | null) {
    this.fallback.set(text);
    if (!text) this.run(this.state.escape());
  }

  protected fromKeyboard(event: FocusEvent): boolean {
    const target = event.target as HTMLElement | null;
    return target === this.host.nativeElement && !!target?.matches?.(':focus-visible');
  }

  protected run(step: TooltipStep) {
    clearTimeout(this.timer);
    if (step === 'wait') {
      this.timer = setTimeout(() => this.run(this.state.delayDone()), TOOLTIP_HOVER_DELAY_MS);
    } else if (step === 'show') {
      this.attach();
    } else if (step === 'hide') {
      this.detach();
    }
  }

  private attach() {
    const element = this.host.nativeElement;
    const text = this.arkaaTooltipOverflow()
      ? truncated(element)
        ? (element.textContent ?? '').replace(/\s+/g, ' ').trim()
        : ''
      : this.text();
    if (!text) {
      this.state.escape();
      return;
    }
    const positions = createFlexibleConnectedPositionStrategy(this.injector, this.host)
      .withPositions([
        { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 4 },
        { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -4 },
      ])
      .withViewportMargin(8);
    this.overlay ??= createOverlayRef(this.injector, {
      positionStrategy: positions,
      scrollStrategy: createRepositionScrollStrategy(this.injector),
      panelClass: 'pointer-events-none',
    });
    if (!this.overlay.hasAttached()) {
      this.panel = this.overlay.attach(new ComponentPortal(TooltipPanel)).instance;
      this.panel.id.set(this.id);
      this.host.nativeElement.ownerDocument?.addEventListener('keydown', this.escapeAnywhere, true);
    }
    this.panel?.text.set(text);
    this.shown.set(true);
  }

  private detach() {
    clearTimeout(this.timer);
    this.host.nativeElement.ownerDocument?.removeEventListener(
      'keydown',
      this.escapeAnywhere,
      true,
    );
    this.overlay?.dispose();
    this.overlay = null;
    this.panel = null;
    this.shown.set(false);
  }
}

/** Whether the element's text is cut off (ellipsis or hidden overflow). */
export function truncated(element: Pick<HTMLElement, 'scrollWidth' | 'clientWidth'>): boolean {
  return element.scrollWidth > element.clientWidth + 1;
}
