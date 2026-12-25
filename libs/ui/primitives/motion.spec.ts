import { describe, expect, it } from 'vitest';
import { DIALOG_MOTION, DRAWER_MOTION, MENU_MOTION } from './motion';

const durations = (classes: string) => classes.match(/duration-\S+/g) ?? [];

describe('overlay motion', () => {
  it('uses motion tokens only, never a fixed duration', () => {
    for (const classes of [DRAWER_MOTION, DIALOG_MOTION, MENU_MOTION]) {
      expect(durations(classes).length).toBeGreaterThan(0);
      for (const duration of durations(classes)) expect(duration).toMatch(/^duration-\(--motion-/);
    }
  });

  it('fades menus and popovers in over 160 ms with a 4 px slide, animating only opacity and transform', () => {
    expect(MENU_MOTION).toContain('duration-(--motion-base)');
    expect(MENU_MOTION).toContain('transition-[translate,opacity]');
    expect(MENU_MOTION).toContain('starting:opacity-0');
    expect(MENU_MOTION).toContain('starting:-translate-y-1');
  });
});
