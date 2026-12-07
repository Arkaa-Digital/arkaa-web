import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const lib = (name: string) => fileURLToPath(new URL(`./libs/${name}/index.ts`, import.meta.url));

/** Application entry points only bootstrap Angular; they hold no logic to unit test. */
export const ENTRY_POINTS = ['apps/**/main.ts', 'apps/**/bootstrap.ts'];

/**
 * Coverage baseline recorded by WEB-010: these files existed before the gate and are exercised
 * by the Playwright suites (e2e/) rather than unit tests. New files are measured; remove an entry
 * once its unit tests reach the floor.
 */
export const COVERAGE_BASELINE = [
  'apps/shell/layout.ts',
  'apps/shell/menu.ts',
  'libs/core/shell-session.ts',
  'libs/ui/fields/date-age-field.ts',
  'libs/ui/fields/digits-field.ts',
  'libs/ui/fields/fields-demo.ts',
  'libs/ui/fields/file-repeater.ts',
  'libs/ui/fields/photo-capture.ts',
  'libs/ui/fields/touched.ts',
  'libs/ui/form/drawer-form-demo.ts',
  'libs/ui/form/drawer.ts',
  'libs/ui/form/form-section.ts',
  'libs/ui/table/data-table.ts',
  'libs/ui/table/table-demo.ts',
  'libs/ui/theme-toggle.ts',
  'libs/ui/ui-catalog.ts',
];

export default defineConfig({
  // Same public library entry points as the tsconfig paths.
  resolve: { alias: { '@arkaa/core': lib('core'), '@arkaa/ui': lib('ui') } },
  test: {
    include: ['apps/**/*.spec.ts', 'libs/**/*.spec.ts', 'tools/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['apps/**/*.ts', 'libs/**/*.ts'],
      exclude: ['**/*.spec.ts', 'libs/**/index.ts', ...ENTRY_POINTS, ...COVERAGE_BASELINE],
      reporter: ['text-summary', 'html', 'lcov'],
      thresholds: { statements: 80 },
    },
  },
});
