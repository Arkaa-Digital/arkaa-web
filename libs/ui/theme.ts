import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

const colors = {
  primary: {
    color: 'var(--color-primary)',
    hoverColor: 'var(--color-primary-dark)',
    activeColor: 'var(--color-primary-dark)',
    contrastColor: 'var(--color-primary-contrast)',
  },
  content: {
    background: 'var(--color-surface)',
    borderColor: 'var(--color-border)',
    color: 'var(--color-text)',
  },
};

export const arkaaPreset = definePreset(Aura, {
  semantic: { colorScheme: { light: colors, dark: colors } },
});
export const themeOptions = { darkModeSelector: '.arkaa-dark' };
