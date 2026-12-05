import { providePrimeNG } from 'primeng/config';
import { arkaaPreset, themeOptions } from './theme';
export { ThemeToggle } from './theme-toggle';
export const provideArkaaUi = () =>
  providePrimeNG({ theme: { preset: arkaaPreset, options: themeOptions } });
