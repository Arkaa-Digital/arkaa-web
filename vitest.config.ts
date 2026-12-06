import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['libs/**/*.spec.ts', 'tools/**/*.spec.ts'], setupFiles: ['./vitest.setup.ts'] },
});
