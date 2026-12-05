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
  webServer: [
    { command: 'pnpm start', url, timeout: 180_000 },
    {
      command: 'pnpm start:template',
      url: 'http://127.0.0.1:4201/remoteEntry.json',
      timeout: 180_000,
    },
  ],
});
