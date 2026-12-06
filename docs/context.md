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
WEB-009: CI (`.github/workflows/ci.yml`) only calls the arkaa-deploy shared workflows, pinned by
commit SHA: `angular-build` (pnpm; Vitest, then lint, format check and Playwright, then the
production build) on every PR and push; on PRs `image-check` builds and scans the image
without publishing it; on pushes to main and tags, `image-build` publishes
`ghcr.io/arkaa-digital/arkaa-web@sha256:...`, `trivy-scan` checks it, and `release` runs for `v*` tags.
Every job has its own least-privilege permissions; `tools/ci-config.spec.ts` checks this.
The `Dockerfile` builds the shell and serves it with Alpine's nginx package (upgraded at build
time, so rebuilds take security fixes) as the non-root `nginx` user on port 8080
(`docker/nginx.conf`: SPA fallback, no caching of `index.html`/`importmap.json`/`remoteEntry.json`).
The template remote is not in the image; it stays a local sample on port 4201.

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
formulas.

WEB-003 makes the shell a Native Federation host (`@angular-architects/native-federation` 21.2):

- `apps/shell/main.ts` starts federation with no static remotes; after sign-in `RemoteRegistry`
  (`libs/core/remotes.ts`) reads the remote manifest for the tenant's licences, keeps only
  licensed modules and adds one lazy route per remote before the shell's catch-all. A remote's
  code is fetched only when its route is first opened; its menu entry follows BR-SHL-01 and
  `canViewRemote` blocks deep links without the VIEW permission. A failed manifest call is
  retried on the next load.
- `RemoteManifestApi` is a port; `MockRemoteManifestApi` lists the sample remote (module `TPL`,
  licensed in `MockSessionApi`) until the licence service publishes a UI manifest endpoint.
  The HTTP adapter must accept `remoteEntry` URLs only from an allow-list of origins.
- `apps/template-remote` builds `libs/remote-template` as a remote exposing `./routes`
  (`REMOTE_ROUTES`). Run it with `pnpm start:template` (port 4201) next to `pnpm start`.
- Shared singletons: Angular, RxJS, `angular-auth-oidc-client` (`apps/federation-shared.js`)
  and `@arkaa/core`. `@arkaa/ui` and PrimeNG are bundled per app for now; share them when the
  first module remote uses PrimeNG components, or its theme will not apply.

WEB-016 adds HUB-S01 Workflow Library at `/admin/workflows` (data table with Module and Status
filters, "Clone a template" drawer) and the HUB-S02 text editor at `/admin/workflows/:id`
(`libs/admin/workflows.ts`, unit-tested on the in-memory adapter): published versions are read-only until "Edit as new draft",
Validate lists issues by line, Save draft adds a version, Publish is enabled only for TESTED. The
route and menu need `HUB.WORKFLOW.VIEW` (added to the tenant-admin mock with the `HUB` licence).
`libs/core/workflows.ts` holds the `WorkflowApi` port (list by module and status,
templates, clone a template into DRAFT v1, get a version's text, validate, save a new DRAFT
version, publish) and `InMemoryWorkflowApi` with synthetic workflows. `validateWorkflow` checks the
text form (known fields and step types, unique ids, references, bracketed conditions, an end step)
and reports line numbers; the server re-checks and compiles CEL in CORE-016. BR-HUB-02: only a
TESTED version publishes; publishing retires the previous PUBLISHED version. WEB-008 swaps in the
HTTP adapter.

Next: WEB-010 code quality gates (ready once this merges); admin screens WEB-005/006 need
CORE-006/007 and CORE-010/011.
