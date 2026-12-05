# Context - arkaa-web

WEB-001 added the Angular shell, shared PrimeNG/Tailwind design tokens and a reusable remote
routes template. The UI catalog at `/ui` (public, no data) shows the palette, typography and a
PrimeNG button in light and dark modes.

WEB-002 adds sign-in and the shell frame:

- `libs/core`: `provideArkaaAuth` (Keycloak OIDC, Authorization Code + PKCE S256, tokens in
  session storage, refresh tokens), `ShellSession` (user, tenant, facility, permissions,
  licences), `FacilityStore` (last facility remembered per user on the device), `buildMenu`
  (BR-SHL-01: VIEW permission and licence), `PatientBannerSlot`, and an interceptor adding
  `X-Tenant-Id`, `X-Facility-Id`, `traceparent` and `Idempotency-Key` (POST) to `/api/` calls.
- `SessionApi` is a port; `MockSessionApi` returns synthetic facilities, permissions and
  licences until CORE-007 provides the real session endpoint.
- `apps/shell`: facility picker, top bar with facility switcher (BR-SHL-03 returns home and
  clears the patient banner), user name, theme and sign out; left menu; patient banner slot.
- Playwright tests run against a Keycloak test double that checks the PKCE verifier.

Local sign-in needs a public `arkaa-web` client in the `arkaa-dev` realm (standard flow,
PKCE S256, redirect `http://localhost:4200/*`, web origin `http://localhost:4200`). The DEP-001
realm only has the password-grant `arkaa-dev` client, so this is a follow-up for arkaa-deploy.

Use Node.js 24 and Corepack: `corepack enable`, `pnpm install --frozen-lockfile`, `pnpm start`.
PR CI runs lint, formatting, Vitest, the production build and Playwright.

Next: WEB-003 (Native Federation remotes by licence) and WEB-004 (reusable screen components).
