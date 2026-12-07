import { defineConfig } from '@playwright/test';

/**
 * Running-stack browser tests (WEB-023): run after `make demo` in arkaa-deploy (DEP-014).
 * No dev server and no stubs: the shell, Keycloak and the compact app are the real ones.
 */
export default defineConfig({
  testDir: './e2e-stack',
  timeout: 60_000,
  use: {
    baseURL: process.env['ARKAA_STACK_URL'] ?? 'http://localhost:4200',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
});
