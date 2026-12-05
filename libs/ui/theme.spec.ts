import { describe, expect, it } from 'vitest';
import { arkaaPreset, themeOptions } from './theme';

describe('the shared PrimeNG theme', () => {
  it('uses the same design tokens and theme switch as Tailwind', () => {
    expect(themeOptions.darkModeSelector).toBe('.arkaa-dark');
    expect(arkaaPreset.semantic?.colorScheme?.light?.primary?.color).toBe('var(--color-primary)');
    expect(arkaaPreset.semantic?.colorScheme?.dark?.primary?.color).toBe('var(--color-primary)');
  });
});
