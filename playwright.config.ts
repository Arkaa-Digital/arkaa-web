import { defineConfig } from '@playwright/test';

const url = 'http://127.0.0.1:4200';
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: url,
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  webServer: { command: 'pnpm start --host 127.0.0.1', url },
});
