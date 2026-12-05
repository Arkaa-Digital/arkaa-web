# Context - arkaa-web

WEB-001 adds the Angular shell, shared PrimeNG/Tailwind design tokens, core auth/HTTP/tenant
entry points, and a reusable remote routes template. The UI catalog at `/ui` shows the shared
palette, typography and a PrimeNG button in light and dark modes.

Use Node.js 24 and Corepack. Run `corepack enable`, `pnpm install --frozen-lockfile`,
and `pnpm start`. PR CI checks lint, formatting, Vitest, the production build and
Playwright Chromium smoke coverage.

Next are shell authentication and licensed remote loading in WEB-002 and WEB-003.

WEB-004 part 1 adds field components to `libs/ui` (shown in the `/ui` catalog):
`arkaa-digits-field` (mobile +91 10 digits, pincode 6 digits, Aadhaar 12 digits shown masked
as `XXXX XXXX 1234`) and `arkaa-date-age-field` (date of birth and age in years/months/days
fill each other; age-only entry marks the date as estimated). Both are reactive-forms controls
with built-in validators; rules follow the data dictionary registration screen.
WEB-004 part 2 adds `arkaa-photo-capture` (camera or JPEG upload, centre-cropped square,
re-encoded to at most 200 KB) and `arkaa-file-repeater` (document rows with name, type,
number and one PDF/JPG/PNG file up to 2 MB, with preview). WEB-004 part 3 adds
`arkaa-drawer` (native modal dialog side panel) and `arkaa-form-section` (collapsible, header
counts invalid touched fields, opens on save). WEB-004 part 4 adds `arkaa-data-table`
(search type + debounced search, filters, multi-select, cursor "Load more", keyboard use,
CSV/XLSX export behind `canExport`) with `toCsv` / `toXlsx` helpers that never create
formulas. Next: WEB-003 remotes by licence once WEB-002 merges; admin screens (WEB-005/006)
need CORE-006/007 and CORE-010/011.
