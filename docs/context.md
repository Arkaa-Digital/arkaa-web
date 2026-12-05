# Context - arkaa-web

WEB-001 adds the Angular shell, shared PrimeNG/Tailwind design tokens, core auth/HTTP/tenant
entry points, and a reusable remote routes template. The UI catalog at `/ui` shows the shared
palette, typography and a PrimeNG button in light and dark modes.

Use Node.js 24 and Corepack. Run `corepack enable`, `pnpm install --frozen-lockfile`,
and `pnpm start`. PR CI checks lint, formatting, Vitest, the production build and
Playwright Chromium smoke coverage.

Next are shell authentication and licensed remote loading in WEB-002 and WEB-003.

WEB-002 part 1 adds framework-light building blocks in `libs/core`: `buildMenu` (BR-SHL-01),
`FacilityStore` (last facility per user on the device), `readClaims` and the `SessionApi` port
with a synthetic `MockSessionApi` (until CORE-007), `withArkaaHeaders` (tenant, facility,
trace and idempotency headers for `/api/` only) and `PatientBannerSlot`. Part 2 wires them
into Keycloak sign-in and the shell layout.

WEB-004 part 1 adds field components to `libs/ui` (shown in the `/ui` catalog):
`arkaa-digits-field` (mobile +91 10 digits, pincode 6 digits, Aadhaar 12 digits shown masked
as `XXXX XXXX 1234`) and `arkaa-date-age-field` (date of birth and age in years/months/days
fill each other; age-only entry marks the date as estimated). Both are reactive-forms controls
with built-in validators; rules follow the data dictionary registration screen. Next parts:
file repeater and photo capture, drawer form, data table.
