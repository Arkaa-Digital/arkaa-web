import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_CLASSES } from './theme-mode';
import { ThemeToggle } from './theme-toggle';

/** Minimal document root so the toggle runs without a browser; synthetic only. */
function fakeDocument(...initial: string[]) {
  const classes = new Set(initial);
  vi.stubGlobal('document', {
    documentElement: {
      classList: {
        contains: (name: string) => classes.has(name),
        toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name), on),
      },
    },
  });
  return classes;
}

class Toggle extends ThemeToggle {
  current = () => this.mode();
  pick = (mode: 'dark' | 'high-contrast') => this.choose(mode);
}

describe('theme toggle', () => {
  let classes: Set<string>;
  beforeEach(() => (classes = fakeDocument()));
  afterEach(() => vi.unstubAllGlobals());

  it('starts from the mode already on the page', () => {
    vi.unstubAllGlobals();
    fakeDocument(THEME_CLASSES.dark);
    expect(new Toggle().current()).toBe('dark');
  });

  it('switches to the chosen mode and back to light on a second press', () => {
    const toggle = new Toggle();
    expect(toggle.current()).toBe('light');
    toggle.pick('dark');
    expect(toggle.current()).toBe('dark');
    expect([...classes]).toEqual([THEME_CLASSES.dark]);
    toggle.pick('dark');
    expect(toggle.current()).toBe('light');
    expect(classes.size).toBe(0);
  });

  it('moves from dark straight to high contrast without mixing token sets', () => {
    const toggle = new Toggle();
    toggle.pick('dark');
    toggle.pick('high-contrast');
    expect(toggle.current()).toBe('high-contrast');
    expect([...classes]).toEqual([THEME_CLASSES['high-contrast']]);
  });
});
