import { type ElementRef, signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { groupIndex } from './admin-panel';
import { Disclosure } from './disclosure';

/** A fake element: `contains` knows its own children by name. */
function element(...children: string[]) {
  const node = {
    focus: vi.fn(),
    contains: (target: unknown) => children.includes(target as string),
  };
  return { nativeElement: node } as unknown as ElementRef<HTMLElement> & {
    nativeElement: { focus: ReturnType<typeof vi.fn> };
  };
}

class Panel extends Disclosure {
  readonly gear = element('gear', 'gear-icon');
  readonly body = element('panel-link');
  readonly trigger = signal(this.gear);
  readonly panel = signal<ElementRef<HTMLElement> | undefined>(this.body);
  readonly focusFirst = vi.fn();
  protected override opened() {
    this.focusFirst();
  }
}

const click = (target: string) => ({ target }) as unknown as Event;

describe('top-bar panels', () => {
  it('toggle open and closed and focus the panel content after it renders', async () => {
    const panel = new Panel();
    panel.toggle();
    expect(panel.open()).toBe(true);
    await vi.waitFor(() => expect(panel.focusFirst).toHaveBeenCalled());
    panel.toggle();
    expect(panel.open()).toBe(false);
  });

  it('close on a click outside the trigger and the panel, also on the scrim', () => {
    const panel = new Panel();
    panel.open.set(true);
    panel.outside(click('gear-icon'));
    panel.outside(click('panel-link'));
    expect(panel.open()).toBe(true);
    panel.outside(click('scrim'));
    expect(panel.open()).toBe(false);
    expect(panel.gear.nativeElement.focus).not.toHaveBeenCalled();
  });

  it('return focus to the trigger when Esc closes them', () => {
    const panel = new Panel();
    panel.close(true);
    expect(panel.gear.nativeElement.focus).not.toHaveBeenCalled();
    panel.open.set(true);
    panel.close(true);
    expect(panel.open()).toBe(false);
    expect(panel.gear.nativeElement.focus).toHaveBeenCalledOnce();
  });

  it('ignore outside clicks while closed', () => {
    const panel = new Panel();
    panel.outside(click('scrim'));
    expect(panel.open()).toBe(false);
  });
});

describe('Administration panel keys', () => {
  it('moves with the arrow keys, Home and End, wrapping at the ends', () => {
    expect(groupIndex('ArrowDown', 0, 5)).toBe(1);
    expect(groupIndex('ArrowRight', 4, 5)).toBe(0);
    expect(groupIndex('ArrowUp', 0, 5)).toBe(4);
    expect(groupIndex('ArrowLeft', 2, 5)).toBe(1);
    expect(groupIndex('Home', 3, 5)).toBe(0);
    expect(groupIndex('End', 0, 5)).toBe(4);
  });

  it('ignores other keys and an empty panel', () => {
    expect(groupIndex('a', 0, 5)).toBeNull();
    expect(groupIndex('ArrowDown', 0, 0)).toBeNull();
  });
});
