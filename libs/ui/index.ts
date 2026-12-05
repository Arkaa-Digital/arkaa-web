import { providePrimeNG } from 'primeng/config';
import { arkaaPreset, themeOptions } from './theme';
export { ThemeToggle } from './theme-toggle';
export const provideArkaaUi = () =>
  providePrimeNG({ theme: { preset: arkaaPreset, options: themeOptions } });
export { DigitsField } from './fields/digits-field';
export { DateAgeField, type DateAge } from './fields/date-age-field';
export * from './fields/rules';
