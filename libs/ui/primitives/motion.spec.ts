import { describe, expect, it } from 'vitest';
import {
  DIALOG_MOTION,
  DRAWER_MOTION,
  MENU_MOTION,
  POPOVER_MOTION,
  TOOLTIP_MOTION,
} from './motion';

const durations = (classes: string) => classes.match(/duration-\S+/g) ?? [];

describe('overlay motion', () => {
  it('uses motion tokens only, never a fixed duration', () => {
    for (const classes of [
      DRAWER_MOTION,
      DIALOG_MOTION,
      MENU_MOTION,
      POPOVER_MOTION,
      TOOLTIP_MOTION,
    ]) {
      expect(durations(classes).length).toBeGreaterThan(0);
      for (const duration of durations(classes)) expect(duration).toMatch(/^duration-\(--motion-/);
    }
  });

  it('fades menus, popovers and tooltips in over 160 ms with a 4 px slide, opacity and transform only', () => {
    for (const classes of [MENU_MOTION, POPOVER_MOTION, TOOLTIP_MOTION]) {
      expect(classes).toContain('duration-(--motion-base)');
      expect(classes).toContain('transition-[translate,opacity]');
      expect(classes).toContain('starting:opacity-0');
      expect(classes).toContain('starting:-translate-y-1');
      expect(classes).not.toMatch(/transition-(all|\[.*(width|height|top|left))/);
    }
  });
});
