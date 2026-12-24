import { describe, expect, it } from 'vitest';
import { ICON_NAMES, iconPaths } from './icons';

describe('icon set', () => {
  it('has a path for every listed icon on the 24px grid', () => {
    for (const name of ICON_NAMES) {
      const paths = iconPaths(name);
      expect(paths.length, name).toBeGreaterThan(0);
      for (const d of paths) expect(d).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/);
    }
  });

  it('covers the actions the screens use', () => {
    for (const name of [
      'settings',
      'search',
      'add',
      'more',
      'close',
      'edit',
      'delete',
      'download',
      'filter',
      'printer',
    ] as const) {
      expect(ICON_NAMES).toContain(name);
    }
  });

  it('covers the shell top bar, navigation and Administration panel', () => {
    for (const name of [
      'building',
      'bell',
      'help',
      'patients',
      'tasks',
      'sliders',
      'checklist',
      'workflow',
      'lock',
      'key',
      'audit-log',
      'keyboard',
      'globe',
      'sun',
      'sign-out',
      'module',
    ] as const) {
      expect(ICON_NAMES).toContain(name);
    }
  });
});
