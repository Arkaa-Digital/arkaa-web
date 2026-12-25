import { ElementRef, Injector, input, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';

function button(busy: boolean, variant: 'primary' | 'secondary' = 'primary') {
  const listeners: ((event: Event) => void)[] = [];
  const element = {
    addEventListener: (_: string, fn: (event: Event) => void) => listeners.push(fn),
  } as unknown as HTMLElement;
  class Bound extends Button {
    override readonly busy = input(busy);
    override readonly variant = input(variant);
    readonly view = { classes: this.classes, spinner: this.spinnerColour };
  }
  const injector = Injector.create({
    providers: [{ provide: ElementRef, useValue: new ElementRef(element) }],
  });
  return { bound: runInInjectionContext(injector, () => new Bound()), listeners };
}

const click = () =>
  ({ preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() }) as unknown as Event;

describe('Button busy state', () => {
  it('stops every click while busy, before the screen handlers run', () => {
    const { bound, listeners } = button(true);
    const event = click();
    listeners.forEach((listen) => listen(event));
    expect(event.stopImmediatePropagation).toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(bound.view.classes()).toContain('[&>*:not(.arkaa-spinner)]:invisible');
    expect(bound.view.spinner()).toBe('text-primary-contrast');
  });

  it('lets clicks through when not busy, but not a second click in the same frame', async () => {
    const { bound, listeners } = button(false, 'secondary');
    const event = click();
    listeners.forEach((listen) => listen(event));
    expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
    const second = click();
    listeners.forEach((listen) => listen(second));
    expect(second.stopImmediatePropagation).toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const later = click();
    listeners.forEach((listen) => listen(later));
    expect(later.stopImmediatePropagation).not.toHaveBeenCalled();
    expect(bound.view.classes()).not.toContain('invisible');
    expect(bound.view.spinner()).toBe('text-text');
  });
});
