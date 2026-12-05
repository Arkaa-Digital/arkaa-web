# Context - arkaa-web

WEB-001 adds the Angular shell, shared PrimeNG/Tailwind design tokens, core auth/HTTP/tenant
entry points, and a reusable remote routes template. The UI catalog at `/ui` shows the shared
palette, typography and a PrimeNG button in light and dark modes.

Use Node.js 24 and Corepack. Run `corepack enable`, `pnpm install --frozen-lockfile`,
and `pnpm start`. PR CI checks lint, formatting, Vitest, the production build and
Playwright Chromium smoke coverage.

Next are shell authentication and licensed remote loading in WEB-002 and WEB-003.
