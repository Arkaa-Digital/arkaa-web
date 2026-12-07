/** Light is the approved default; dark and high contrast reuse the same token names (WEB-024). */
export type ThemeMode = 'light' | 'dark' | 'high-contrast';

export const THEME_CLASSES = {
  dark: 'arkaa-dark',
  'high-contrast': 'arkaa-high-contrast',
} as const;

interface ThemeRoot {
  classList: { contains(name: string): boolean; toggle(name: string, force: boolean): boolean };
}

export function readThemeMode(root: ThemeRoot): ThemeMode {
  if (root.classList.contains(THEME_CLASSES['high-contrast'])) return 'high-contrast';
  return root.classList.contains(THEME_CLASSES.dark) ? 'dark' : 'light';
}

export function applyThemeMode(root: ThemeRoot, mode: ThemeMode): void {
  root.classList.toggle(THEME_CLASSES.dark, mode === 'dark');
  root.classList.toggle(THEME_CLASSES['high-contrast'], mode === 'high-contrast');
}
