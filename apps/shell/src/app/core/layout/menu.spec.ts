import { buildMenu } from '@arkaa/core';
import { describe, expect, it } from 'vitest';
import { SHELL_MENU } from './menu';

describe('SHELL_MENU', () => {
  it('shows Settings for the published settings grant of the live session', () => {
    const labels = buildMenu(SHELL_MENU, ['CFG.SETTINGS.VIEW'], ['CFG']).map((i) => i.label);
    expect(labels).toEqual(['Home', 'Settings']);
  });
});
