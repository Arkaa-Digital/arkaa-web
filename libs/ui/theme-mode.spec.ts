import { describe, expect, it } from 'vitest';
import { applyThemeMode, readThemeMode, THEME_CLASSES } from './theme-mode';

function root(...initial: string[]) {
  const classes = new Set(initial);
  return {
    classes,
    classList: {
      contains: (name: string) => classes.has(name),
      toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name), on),
    },
  };
}

describe('theme mode', () => {
  it('reads light when no theme class is set', () => {
    expect(readThemeMode(root())).toBe('light');
    expect(readThemeMode(root(THEME_CLASSES.dark))).toBe('dark');
    expect(readThemeMode(root(THEME_CLASSES['high-contrast']))).toBe('high-contrast');
  });

  it('sets exactly one theme class so the token sets never mix', () => {
    const el = root(THEME_CLASSES.dark);
    applyThemeMode(el, 'high-contrast');
    expect([...el.classes]).toEqual([THEME_CLASSES['high-contrast']]);
    applyThemeMode(el, 'light');
    expect(el.classes.size).toBe(0);
    applyThemeMode(el, 'dark');
    expect([...el.classes]).toEqual([THEME_CLASSES.dark]);
  });
});
