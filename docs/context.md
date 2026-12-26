# Context - arkaa-web

WEB-001 added the Angular shell, shared PrimeNG/Tailwind design tokens and a reusable remote
routes template. The UI catalog at `/ui` (public, no data) shows the palette, typography and a
PrimeNG button in light and dark modes.

WEB-002 adds sign-in and the shell frame:

- `libs/core`: `provideArkaaAuth` (Keycloak OIDC, Authorization Code + PKCE S256, access and
  refresh tokens in memory only via `TokenMemoryStorage`; session storage keeps only the redirect
  flow data, so a reload signs in again silently), `ShellSession` (user, tenant, facility, permissions,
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
- `apps/template-remote` is the sample remote, laid out like the shell: screens in
  `src/app/features/template/feature-*`, `REMOTE_ROUTES` (lazy per screen) published by
  `features/template/index.ts` and exposed as `./routes`. The lint keeps the shell and the remote
  from importing each other. Run it with `pnpm start:template` (port 4201) next to `pnpm start`.
- Shared singletons: Angular, RxJS, `angular-auth-oidc-client` (`apps/federation-shared.js`)
  and `@arkaa/core`. `@arkaa/ui` is bundled per app.

WEB-015 adds TEN-S01/S02 at `/admin/organisation` (WEB-022 moved it to
`apps/shell/src/app/features/organisation/feature-organisation`, with the tenant profile and the
facilities in `FacilitiesStore` under `data-access`; the route needs
`TEN.ORG.VIEW`, other roles get "Not available yet"): tenant profile form and facility table with
add/edit in the drawer and deactivate (effective today in the facility's time zone, or the
tenant's when it inherits one; `facilityToday` is shared by screen and adapter). `libs/core/organisation.ts` holds the `OrganisationApi` port (records are `FacilityRecord`; `Facility` stays the session type) (TEN-S01 tenant
WEB-015 part 1: `libs/core/organisation.ts` holds the `OrganisationApi` port (records are `FacilityRecord`; `Facility` stays the session type) (TEN-S01 tenant
profile; TEN-S02 facilities: list, add, edit, deactivate with an effective date) and
`InMemoryOrganisationApi` with synthetic data (facility ids match `MockSessionApi`). Fields follow
the data dictionary (`tenant_master`, `facility_master`; no PAN column). Rules: `validateProfile`,
`validateFacility`, `isGstin` (format only); BR-TEN-01 facility code upper-cased, unique per tenant
and never changed by an edit; BR-TEN-02 no delete, a facility stays active until its effective date in
its own time zone (`localDate` in `libs/core/local-date.ts`), so a future date is a scheduled deactivation. WEB-005 swaps in the HTTP adapter from CORE-006.

WEB-013 adds MDM-S01/S02 Global Indicators at `/admin/masters` (WEB-022 moved it to `apps/shell/src/app/features/masters/feature-global-indicators`, state in `GlobalIndicatorsStore`;
the route needs `MDM.MASTER.VIEW`, other roles get "Not available yet"): indicators grouped by
module with search and a system marker; per indicator add a value (drawer), relabel, move up or
down and deactivate. `libs/core/global-indicators.ts` holds the `GlobalIndicatorApi` port and
`InMemoryGlobalIndicatorApi` with synthetic data; BR-MDM-01 (code unique per indicator, upper
case, read-only; system values can be relabelled but not deactivated; display text required) is enforced in the adapter
and must be enforced again by the CORE-032 HTTP API. WEB-006 swaps in the HTTP adapter.

Next: WEB-010 code quality gates (ready once this merges); admin screens WEB-005/006 need

WEB-017 adds IAM-S03 Roles and permissions at `/admin/roles` (WEB-022 moved it to `apps/shell/src/app/features/admin/feature-roles`, roles and catalogue in `RolesStore`; route and menu
need `IAM.ROLE.VIEW`): role list with templates marked, clone under a new code and name, a
permission grid by module and screen (one tick per action, no SA.*), the requires-MFA flag
(forced on while admin permissions are ticked) and "Who has this role".
`libs/core/roles.ts` holds the `RoleApi` port (list roles, get a role with its
permissions and holders, clone under a new code and name, set permissions and the MFA flag, the
permission catalogue by module and screen) and `InMemoryRoleApi` with synthetic default roles and
users. `checkPermission` enforces BR-IAM-01 (MODULE.SCREEN.ACTION from the catalogue, including
module-specific actions) and BR-IAM-02 (SA._ never); default roles are read-only templates; a role
holding admin-screen permissions must keep requires-MFA (BR-IAM-05). WEB-005 swaps in the HTTP
adapter from CORE-007.

WEB-012 adds keyboard shortcuts (BR-SHL-06): `ShortcutMap` in `@arkaa/core` maps Ctrl+K
(focus the header search), Alt+1 to Alt+9 (visible menu sections only), Esc (close the top
open dialog or drawer) and Ctrl+N / Ctrl+S (sent to the active screen, browser default blocked
when no handler). Screens call `inject(ShellShortcuts).register({ create, save })` and release
the returned function on destroy. WEB-036: in an open drawer Ctrl+S (Cmd+S) presses the footer's
enabled primary Save, the last submit button (`libs/ui/form/drawer-keys.ts`); the shell map leaves
a key already handled (`defaultPrevented`) alone, so the screen's own save does not run twice. The header "Shortcuts" button opens the help panel.

Next: WEB-013 and WEB-014 build the Global Indicator and Configuration Centre screens on
in-memory adapters; WEB-006 wires them to CORE-031/032. WEB-005 needs CORE-006/007.

WEB-010 quality gates (all run by `angular-build` in CI): ESLint with Angular and template
accessibility rules (inline templates included), Prettier check, Vitest with v8 coverage that fails
below 80% statements (raised from 70% by WEB-022) across `apps/` and `libs/` (`vitest.config.ts`; app entry points are excluded,
existing files that Playwright covers are a recorded baseline by path, remove entries as unit tests
reach the floor), and `pnpm audit --audit-level high`.
`pnpm-workspace.yaml` overrides raise `websocket-driver`, `http-proxy-middleware` and `tar` in the
build toolchain to patched versions; `fflate` is 0.8.3. Moderate advisories in build tools remain.
`tools/quality-gates.spec.ts` checks the gates.

WEB-011 idle sign-out (BR-SHL-02), part 1: `libs/core/idle.ts` holds `IdleTimer` (countdown with a
warning one minute before, reset on activity; default 15 minutes, `cfg:session.idle_minutes` after
CORE-031) and `DraftStore` (form values saved on the device per user and facility, offered once, to
the same user only). Part 2: `IdleSession` (`libs/core/idle-session.ts`) starts the countdown once
a facility is chosen (`IDLE_SETTING` token), shows the warning dialog, saves registered form values
and always signs out, even when a form's reader fails. Forms call `IdleSession.register(key, read)`
and `claim(key)`; the Patient banner demo form in the shell layout is the first registered form.

WEB-014 parts 3-4: the CFG-S01 Configuration Centre at `/admin/settings` (route needs
`CFG.SETTING.VIEW`, other roles get "Not available yet"); the screen (`libs/admin/settings.ts`, unit-tested on
the in-memory adapter) with level, facility and department pickers that show the effective value and
its source.

WEB-014 part 1: `libs/core/settings.ts` holds the `SettingsApi` port
(list keys by module with search, get a key with its overrides, departments of a facility, set an
override with an expected version). Pure rules:
`resolveEffective` (BR-CFG-01, department → facility → tenant → default, pending values ignored),
`validateSetting` (number range TC-CFG-04, boolean, enum, duration in whole minutes stored as
`PT<n>M`) and `saveErrorText` (a stale save shows the newer value and keeps it). Keys with
`requiresApproval` save as pending. `InMemorySettingsApi` (`libs/core/settings-memory.ts`) holds
synthetic keys and overrides; a facility or department scope must belong to the tenant. WEB-006 swaps
in the HTTP adapter from CORE-031.

WEB-016 parts 3-4: HUB-S01 Workflow Library at `/admin/workflows` (data table with Module and Status
filters, "Clone a template" drawer) and the HUB-S02 text editor
(`libs/admin/workflows.ts`, unit-tested on the in-memory adapter): published versions are read-only until "Edit as new draft",
Validate lists issues by line, Save draft adds a version, Run test moves a saved DRAFT without issues to TESTED, Publish is
enabled only for a TESTED version with no unsaved edits. The route and menu need `HUB.WORKFLOW.VIEW`
(added to the tenant-admin mock with the `HUB` licence); the editor is at `/admin/workflows/:id`.

WEB-016 part 1: `libs/core/workflows.ts` holds the `WorkflowApi` port (list by module and status,
templates, clone a template into DRAFT v1, get a version's text, validate, save a new DRAFT
version, test a version, publish). `validateWorkflow` checks the
text form (known fields and step types, unique ids, references, bracketed conditions, an end step)
and reports line numbers; the server re-checks and compiles CEL in CORE-016. BR-HUB-02: a test run moves a DRAFT
without issues to TESTED, only a TESTED version publishes. `InMemoryWorkflowApi` (`libs/core/workflows-memory.ts`) holds synthetic workflows and templates; its test run checks validation only, and publishing retires the previous PUBLISHED version. WEB-008 swaps in the HTTP adapter and the CORE-016 dry run.

WEB-022 part 2 (frontend standard §5.1): every Arkaa API call carries `X-Correlation-Id`; every
non-GET write carries an `Idempotency-Key` (a caller's key is kept for retries). `errorInterceptor`
(`libs/core/http-errors.ts`, last in the chain) turns failures into a typed `AppError` (kind, status,
code, field errors) from the RFC 9457 problem body and never passes on text that looks like a stack
trace. Part 3 (`libs/core/http-resilience.ts`): every API call times out (15 s default,
`REQUEST_TIMEOUT_MS` per request, e.g. 8 s for search); GET/HEAD/OPTIONS are retried after network
errors only, at most 3 times with backoff and jitter (writes never); `offlineInterceptor` fails API
calls at once while the device is offline (outbox routing comes with the offline engine);
`LoadingIndicator` shows a progress bar under the header only for calls longer than 300 ms. Chain:
auth, headers, then `API_INTERCEPTORS` (`libs/core/http-chain.ts`): typed errors, 401 refresh,
offline, loading, timeout/retry (one deadline per attempt). Part 4
(`libs/core/token-refresh.ts`): on 401 from the API the session is refreshed once (`TokenRefresh`,
shared by concurrent requests; only a late request with the replaced token reuses the new one, so a
new sign-in never gets an earlier session's token; a 401 for a token of an ended sign-in is passed
on without refresh or retry) and the request is retried once with its original
idempotency key; a failed refresh or a second 401 returns the original 401.
WEB-022 part 1 (frontend standard §6.1): production builds of `shell` and `template-remote` fail
above the budgets in `angular.json` (initial 300 kB, any script 150 kB, any component style 6 kB;
raw size, stricter than the compressed figures of the standard). Packages shared through Native
Federation are emitted separately and are not counted by these budgets. Still to do in WEB-022:
runtime `/assets/config.json`, interceptor chain in `core/http`, zoneless/OnPush and strict flags,
80% coverage, then the core/shared/features folder move once the open web PRs have merged.

WEB-022 part 3 (frontend standard §1): `tsconfig.json` adds `noImplicitOverride`,
`noPropertyAccessFromIndexSignature`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`
to `strict`; every component uses `ChangeDetectionStrategy.OnPush` and ESLint
(`prefer-on-push-component-change-detection`) fails the build otherwise; `tools/strict-onpush.spec.ts`
checks both. WEB-022 zoneless slice: both entry points call `provideZonelessChangeDetection()`
explicitly and no zone.js is installed or loaded (`tools/zoneless.spec.ts`). Still to do in WEB-022: 80% coverage,
self-hosted icons, token storage (owner question on #47), then the core/shared/features folder move.

WEB-022 self-hosted assets (frontend standard: fonts and icons self-hosted): Inter comes from the
installed `@fontsource-variable/inter` package and is bundled with the shell; no page, stylesheet
or component loads a stylesheet, font, icon or script from another origin, and
`tools/self-hosted-assets.spec.ts` fails the build if one does. The shell uses no icon font yet; an
icon set added later must be bundled the same way.

WEB-022 part 2 (frontend standard: runtime config): the shell reads `/assets/config.json`
(`authority`, `clientId`, `apiBaseUrl`) before Angular starts (`libs/core/runtime-config.ts`); a
missing or invalid file stops start-up with a clear error. The development file is
`apps/shell/public/assets/config.json`; a deployment replaces that file, no rebuild needed.

WEB-022 template calls (frontend standard §3.2 and §15): ESLint rule
`arkaa/no-template-call-with-arguments` (`tools/eslint/template-calls.mjs`) fails the lint for any
call with arguments in a template outside an event binding (`label(row)`, `items().join(', ')`,
`key()(row)`); signal reads, event handlers, `$any()` and pipes stay allowed. Screens derive such
values with `computed()` rows (organisation, roles, users, settings, file repeater, data table) or
a pure pipe. `tools/template-calls.spec.ts` checks the rule.

WEB-022 dependency rules (frontend standard §2.1, ADR-027): `eslint.config.mjs` fails the lint for
`import-x/no-cycle` and for `import-x/no-restricted-paths` zones: libraries never import apps;
`libs/ui` (shared) imports no core, screen or plug-in code; `libs/core` imports no screens or
plug-ins; the plug-in never imports `libs/admin`; outside its own folder a library is reached only
through `@arkaa/<lib>` (its `index.ts`; the lazy UI catalog route is the one exception).
`tools/lint-boundaries.spec.ts` checks the rules; vitest resolves `@arkaa/core` and `@arkaa/ui`.

WEB-020 part 1: `libs/core/organisation-structure.ts` holds the `OrganisationStructureApi` port
(TEN-S03 departments and cost centres per facility) and `InMemoryOrganisationStructureApi` with
synthetic data. Department types follow the data dictionary (CLINICAL, DIAGNOSTIC, SUPPORT, ADMIN);
codes are upper-cased, unique per facility and unchanged by edits; a department's cost centre must
belong to its facility. Part 2 adds the TEN-S04 ward tree (`wardTree`: wards with rooms and beds)
with ward types, gender rule, room category and bed class from GI-0016 Bed Class (also the tariff
class); ward codes and room/bed numbers are upper-cased, unique per facility or ward and unchanged by
edits; a bed's room must be in its ward. BR-TEN-06 (`canSetBedState`): the screen may set BLOCKED or
MAINTENANCE with a reason and return to ACTIVE; RETIRED (deactivation) is not offered until the
occupancy check exists. Part 3 adds TEN-S03 `/admin/departments` (`apps/shell/departments.ts`, permission
`TEN.S03.VIEW`): departments of the current facility with type, specialty and cost centre; add and
edit in the drawer, the code is read-only once saved. Part 4 adds TEN-S04 `/admin/wards` (`apps/shell/ward-setup.ts`, permission
`TEN.S04.VIEW`): the ward, room and bed tree of the current facility with add and edit at each level
(codes and numbers read-only once saved); Block and Maintenance ask for a reason, Return to active
clears it; other states are read-only and the screen shows "Deactivation available later".

WEB-018 part 1: `libs/core/users.ts` holds the `UserApi` port (IAM-S01: search by name or login
with status and role filters, invite, disable, enable) and `InMemoryUserApi` with synthetic users
(`example.test`). BR-IAM-04 users are disabled, never deleted; BR-IAM-08 an invite needs a role
and `canSignIn` is false without an active role. Part 2: IAM-S01 Users at `/admin/users`
(WEB-022 moved it to `apps/shell/src/app/features/admin/feature-users`, users in `UsersStore`; the route needs `IAM.USER.VIEW`): search, status filter, invite in the
drawer (name, email, facility, one role), disable and enable. MFA reset waits for the auth service;
WEB-005 swaps in the HTTP adapter from CORE-007 and adds IAM-S02.

WEB-019 part 1: `libs/core/number-series.ts` holds the `NumberSeriesApi` port (list with the last
number issued, read one, create, change pattern) and `InMemoryNumberSeriesApi` with synthetic series.
`patternIssues` enforces BR-NUM-04 for GST invoice series (at most 16 characters; letters, digits,
/ and -; spec tokens only: {YYYY}=4, {YY}=2, {FY}=4, {MM}=2, {SEQ:n}=n; {TENANT}=30, {FAC}=20 and {DEPT}=20 count
at their longest dictionary code length, so a GST pattern cannot overflow; every pattern
has exactly one {SEQ:n} with n from 1 to 12; other tokens are refused); BR-NUM-01 unique code,
BR-NUM-02 reset rules and BR-NUM-05 (pattern locked after the first number of the period) are
checked in the adapter. Part 2 adds the NUM-S01 screen; WEB-006 swaps in the CORE-011 adapter.
WEB-019 part 2: `/admin/number-series` (`apps/shell/number-series.ts`, permission `CFG.NUM.VIEW`)
lists series with module, pattern, scope, reset rule, gap-free flag and last number issued. With
`CFG.NUM.EDIT` a drawer creates a series or changes the pattern of an unused one; pattern problems
show while typing, a used pattern is read-only with the reason (BR-NUM-05), gap-free is display only.

Next: admin screens WEB-005/006 need
CORE-006/007 and CORE-010/011.

WEB-023: the shell loads its session from `GET /api/v1/me` (CORE-034) through `HttpSessionApi`
(`libs/core/session-http.ts`); a response off the contract stops sign-in. The top bar shows the
display name and tenant name from that response. Browser tests stub the endpoint in
`e2e/keycloak-mock.ts`; `e2e/session.spec.ts` covers sign-in, session and sign-out.
`e2e-stack/session.spec.ts` runs the same flow against the running stack without stubs
(`pnpm e2e:stack` after arkaa-deploy `make demo`; `ARKAA_STACK_URL` overrides the shell URL).

Run sign-in locally:

1. arkaa-deploy `make up`: Keycloak on `http://localhost:8080`, realm `arkaa-dev`, public client
   `arkaa-web` (PKCE S256, redirect `http://localhost:4200/*`); tokens carry the `tenant_id` claim
   and the `arkaa-platform` audience.
2. Start the compact runtime on port 8081 (Keycloak holds 8080) with
   `--server.port=8081`,
   `--spring.security.oauth2.resourceserver.jwt.issuer-uri=http://localhost:8080/realms/arkaa-dev`
   and `--arkaa.session.preview-user=<subject>`, where `<subject>` is the `sub` of the dev user
   (Keycloak admin console > Users > `tenant-admin` > ID). The preview session answers only for
   that subject in the dev tenant `00000000-0000-4000-8000-000000000001`; any other user gets 403.
3. Here `pnpm start` and open `http://localhost:4200`; sign in as `tenant-admin`. The shell calls
   `apiBaseUrl` `/api/` from `apps/shell/public/assets/config.json` on its own origin, and the dev
   server forwards `/api` to `http://localhost:8081` (`apps/shell/proxy.conf.json`).
   DEP-014 (`make demo`) serves the shell and `/api/` from one origin and runs the stack end to end.

WEB-024 (approved theme): `libs/ui/tokens.css` carries the approved
white and orange palette (status chips, clinical flags, beige, borders, compact type: page title 22px,
card radius 10px) plus dark and `.arkaa-high-contrast` variants; `tools/theme-tokens.spec.ts` checks the
values, WCAG AA contrast for every text pair (7:1 in high contrast) and that no hex colours sit outside
the tokens. Primary is #BC5B00, the canvas #C25E00 darkened to reach 4.5:1 with white button text.
The shell has the 60px top bar (self-hosted logo, facility switcher, patient search with Ctrl K,
online/pending indicator from `ConnectionStatus`, avatar) and the 220px menu with the active item on
accent-soft; dense tables use tabular numbers. `/sign-in` is the canvas sign-in artboard (beige brand
panel with logo, white form, hospital sign-in through PKCE, offline PIN shown as not yet enrolled);
WEB-023 makes it the entry point. The theme toggle offers dark and high contrast (`libs/ui/theme-mode.ts`
keeps one theme class at a time); cards, form sections and tables use the 10px card radius.

WEB-021 part 1: `libs/core/run-monitor.ts` holds the `RunMonitorApi` port (HUB-S03: runs by status,
step history, retry of failed runs keeping the trigger event id with no second run (BR-HUB-03),
cancel of running runs) and `maskPayload` for fields marked as patient data (BR-HUB-06);
`libs/core/task-inbox.ts` holds the `TaskInboxApi` port (HUB-S04: open tasks for the user or their
roles, soonest due first; approve, reject with a required comment, complete). Both have in-memory
adapters with synthetic data. Next: part 2 adds the two screens, routes and the browser flow.
WEB-021 part 2: `/admin/workflow-runs` (`apps/shell/run-monitor.ts`, permission `HUB.S03.VIEW`)
lists runs by status; a drawer shows the step history and the payload masked with `maskPayload`
(BR-HUB-06), retries failed runs (same trigger event id, BR-HUB-03) and cancels running ones.
`/my-tasks` (`apps/shell/my-tasks.ts`, permission `HUB.S04.VIEW`, granted to all staff in the synthetic
session) is built on libs/ui per DOC-007 08f/08g: Open, Overdue and Done today quick filters, the
role the task waits on in words, and a drawer with the task's facts to approve or reject (comment
required) or mark a step done. `TaskInboxApi.doneToday` lists what the user closed today.

WEB-005 part 1 adds `HttpOrganisationApi` (`libs/core/organisation-http.ts`): TEN-S01/S02 against
the organisation service (CORE-006, `/api/organisation/v1`): profile, facilities (all cursor
pages), create, update with `If-Match` from the last read version, deactivation with an effective
date; 404/409/400 become the screen's `not-found`/`duplicate-code`/`invalid`. The screens use it
only when `/assets/config.json` has `"liveApis": ["organisation"]`; without it they keep the
in-memory adapter, so the demo is unchanged until the demo user has tenant-wide `TEN.PROFILE.EDIT`
and `TEN.FACILITY.MANAGE`. CORE-006 does not store the tenant default time zone, billing GSTIN,
HFR id or NABH status yet: the adapter sends them and shows `Asia/Kolkata`, none, none and
`NONE` when the service returns nothing.
The screens have no facility address field yet: the adapter sends the stored address back on
update and an empty address object on create; an empty facility time zone is sent as the tenant
default; codes are sent in upper case as the service requires.

WEB-006 part 1 adds `HttpGlobalIndicatorApi` (`libs/core/global-indicators-http.ts`): MDM-S01/S02
against the configuration service (CORE-032, `/api/configuration/v1/global-indicators`): the
catalogue one owner module at a time (`INDICATOR_MODULES`), values in service order (all cursor
pages) and the tenant display text (`PUT .../values/{code}/label`); 404/409/400 become
`not-found`/`locked-value`/`empty-display`. A tenant can only change the display text of shared
values, so adding, reordering and deactivating answer `locked-value` without a call. The screen
uses it only when `/assets/config.json` lists `"global-indicators"` in `liveApis`; otherwise it
keeps the in-memory adapter.

WEB-006 part 2 adds `HttpSettingsApi` (`libs/core/settings-http.ts`): CFG-S01 against the
configuration service (CORE-031, `/api/configuration/v1/settings`). Key names, types and ranges
come from `SETTING_CATALOG` until the service publishes key metadata; values are the latest
revision per level (`.../overrides/{LEVEL}/versions`, newest first, cleared levels skipped,
a level refused with 400 by the key's scope policy treated as empty; department history only
when the session has a department). Writes send
`PUT .../overrides/{LEVEL}` with a fresh `Idempotency-Key` and `If-Match` (quoted revision id, or
`"none"` for the first change); 400/404/409 become `invalid-value`/`unknown-key`/`conflict`. The
service derives scope from the signed session, so another facility answers `invalid-scope`
without a call; the scope comes from the bearer session (`settingsSessionScope`): the service checks
`X-Facility-Id` against the bearer `facility_id` claim, so the adapter works only while the shell
facility is that facility (department from `department_id`); after a switch to another facility it
answers `invalid-scope` without a request until the sign-in issues a token for that facility. The screen
uses it only when `/assets/config.json` lists `"settings"` in `liveApis`; the platform catalog
(`config_key_master`) must hold the same keys, otherwise reads and writes answer `unknown-key`.
NUM-S01 keeps the in-memory `NumberSeriesApi` (no number series HTTP path in the contract).

WEB-005 adds `HttpFacilitySelectionApi` (`libs/core/facility-selection-http.ts`) for shell sign-in
step 3 on the auth service (CORE-007): `POST /api/auth/v1/me/facility` signs the choice, then
`GET /api/auth/v1/me/permissions` with `X-Facility-Token` returns the effective permissions;
401/403 become `session-ended`/`not-assigned`. `ShellSession.selectFacility` uses it when
`FACILITY_SELECTION` is set (`liveApis: ["auth"]`): permissions and `facilityToken` follow the
signed selection, start empty, are cleared while a new selection runs, stay empty when it is
refused, and only the latest of overlapping facility switches applies its result. The
selection is bound to the bearer token, so it must be renewed after a token refresh. Without
"auth" the permissions from `GET /api/v1/me` apply (compact demo preview session). IAM-S01..S03
keep the in-memory adapters: the contract has no user or role administration path yet.
The Settings menu and route use the published `CFG.SETTINGS.VIEW` (CORE-031); `toSessionInfo` reads
the compact preview's older `CFG.SETTING.VIEW` as that code so the preview menu is unchanged.

WEB-008 part 1 adds `HttpPipelineApi` (`libs/core/pipelines-http.ts`) for pipelines (kind PIPELINE)
on the workflow service (CORE-016, `/api/workflow/v1/pipelines`): upload the JSON definition as a
new version, read a version, dry-run on sample rows and references, publish with sample rows (the
server re-runs them). 422 `HUB-PIPELINE-INVALID` errors become `{ path, message }` issues by JSON
pointer; 403/404/409 become `forbidden`/`not-found`/`conflict`. The pipeline editor is at
`/admin/workflows/pipelines` (button "Pipeline editor" on the library) and works only when
`/assets/config.json` lists `"pipelines"` in `liveApis` and the user has tenant-wide
`HUB.EDITOR.EDIT` (`HUB.PIPELINE.PUBLISH` to publish); otherwise it says so. With `"pipelines"`
live the library (`/admin/workflows`) lists only the tenant's pipelines from the CORE-041 list
(`HttpPipelineApi.list`, up to five pages of 100): name in words, area "Data pipelines", Active
once a version is published, no last run (the list has none). Opening one goes to the pipeline
editor with `?code=&version=` (its latest version); "New workflow" opens the empty pipeline
editor. Processes have no service API, so the synthetic processes and templates appear only
without the live service and are never mixed with live data. The live list is read once per visit and searched
and filtered in the browser; without tenant-wide `HUB.EDITOR.EDIT` the library shows a notice
instead of failing.

The run monitor (`/admin/workflow-runs`) uses `HttpRunMonitorApi` (`libs/core/run-monitor-http.ts`)
on the CORE-028 pipeline runs when `/assets/config.json` lists `"pipeline-runs"` in `liveApis`;
otherwise it keeps the synthetic in-memory runs. It lists the caller's own runs in the current
facility (up to five pages of 100), shows the pipeline code in words and steps as "Step n", maps
queued runs to Running, and retries a failed run from its failed step. The service keeps no
payload in a run, so the detail shows none; it has no cancel, so cancel is refused without a call.
404 is `not-found`, 403 and 409 are `not-allowed`.

My Tasks (`/my-tasks`) uses `HttpTaskInboxApi` (`libs/core/task-inbox-http.ts`) on the CORE-039
task inbox when `/assets/config.json` lists `"workflow-tasks"` in `liveApis`; otherwise it keeps
the synthetic in-memory tasks. It reads the tasks assigned to the caller (`assignment=USER`, shown
as "Assigned to you") and to their confirmed roles (`ROLE`), up to five pages of 100 each, soonest
due first. The service returns only id, kind and due time, so an approval reads "Approve request"
and a human task "Task to complete", with no subject, facts or requester. A decision is sent only
for a listed task; a rejection needs a comment and a comment is at most 1000 characters (both
checked before sending, in both adapters). Every refusal (404) reads "This task can no longer be
changed". "Closed today" lists the tasks decided in this session, as the service keeps no such list.

WEB-026 makes `@arkaa/ui` the only component kit (frontend standard section 11) and removes
PrimeNG. Primitives in `libs/ui/primitives`: `button[arkaaButton]` (primary, secondary, ghost,
danger; compact; icon-only needs `label`), `arkaa-page-header`, `arkaa-status-chip`,
`arkaa-badge`, `arkaa-kpi-card`, `arkaa-tabs` and `arkaa-filter-chips`, all shown at `/ui`.
`tools/ui-kit-only.spec.ts` fails the tests when a screen uses a raw `<table>`, a `<button>`
without `arkaaButton` or a PrimeNG import; screens built before the rule are on a baseline that
may only shrink.
The data table has a "Columns" chooser (`arkaa-menu` checkbox items, `menuitemcheckbox`); hidden
columns are left out of the view and of CSV/XLSX export, and the last visible column cannot be hidden.
With `serverSort` the table sends `sort` in `TableQuery` and reloads the first page on a header
click; without it `sort` is null and loaded rows are sorted in the browser.

WEB-027 rebuilds the shell frame to the approved DOC-007 designs (`apps/shell/src/app/core/layout`):
one-row top bar (`top-bar.ts`: logo, facility switcher on `arkaa-menu`, search with Ctrl K,
online status, bell, help, gear, avatar), the avatar menu (`account-menu.ts`: name, theme Light /
Dark / High contrast, keyboard shortcuts, language, sign out), the Administration panel under the
gear (`admin-panel.ts`) and the left navigation for hospital work only (`side-nav.ts`, Collapse
on desktop, icon rail below 1100 px, menu button and drawer below 640 px). `navigation.ts` holds
`HOSPITAL_MENU` and `ADMIN_GROUPS` (Organisation, Users and roles, Settings, Masters, Workflows;
Security and sign-in, Licences and Audit log have no screen yet and appear when a page is listed);
pages and groups follow BR-SHL-01 (VIEW permission and licence). Admin pages show the breadcrumb
"Administration / <group>" and links to the group's pages (`admin-header.ts`); `/admin` lists the
groups. Alt+n follows the left navigation. `e2e/app-shell.spec.ts` holds the visual baselines at
1440, 768 and 390 px; `e2e/admin-nav.ts` opens admin pages through the gear in tests.
Next: WEB-028 rebuilds the admin pages on `arkaa-page-header` and moves the page links into it.
WEB-028 part 1 rebuilds Organisation (TEN-S01/S02) to DOC-007 03 and 03b on libs/ui: page header
with Save, the hospital profile as a reactive form in sections (Hospital profile, Contact, Tax and
billing) with rule messages from `validateProfile`, the facilities table on `arkaa-data-table`
(type and NABH shown by name, row menu Edit and Deactivate with a confirm dialog), the facility
drawer with Cancel and Add facility, the sticky save bar, the unsaved-changes guard on the route
and toasts (`arkaa-toaster` now sits in the shell). `DataTable.reload()` reloads page one after a
screen saves a row.
WEB-028 part 2 rebuilds Users (IAM-S01) to DOC-007 04 and 04b: page header "Users and roles"
with Invite user, status chips with counts (All, Active, Invited, Disabled), the users table on
`arkaa-data-table` (roles and facilities by name, "No active role" when BR-IAM-08 stops sign-in,
row menu Enable and Disable) and the Invite user drawer with the server's reason under its field.
WEB-028 part 3 rebuilds the Configuration Centre (CFG-S01) to DOC-007 05: groups by module with
readable names on the left, the group's settings on the right (switch for yes/no keys, number with
unit, options by name), "Applies to" (whole hospital, a facility, a department) with the source of
each value, the fixed save bar saving all changed rows (pending approval and conflicts reported per
row) and the unsaved-changes guard. libs/ui adds `arkaa-switch`.
WEB-028 part 4 rebuilds Global Indicators (MDM-S01/S02) to DOC-007 06: the lists on the left
(where each is used, no module codes), the values as an ordered list with drag to reorder
(`@angular/cdk/drag-drop`) and Move up / Move down in the row menu for keyboard users, inline
edit with Cancel and Save, Deactivate (not for system values), and the Add value drawer; toasts
confirm each change. Number series keeps its screen until it has an approved design.

WEB-008 part 1: the Workflow library (`/admin/workflows`) is rebuilt on libs/ui to DOC-007 08
(`feature-library/workflow-library.page.ts`): page header with "New workflow" (starts from a template),
status chips with counts, columns Name, Area, Steps, Last run and Status. Areas and statuses are words
(`workflows-view.ts`: PUBLISHED reads "Active"); `WorkflowSummary.steps` is optional and filled by the
in-memory adapter. The pipeline editor keeps its route but has no entry on the library until its design
(arkaa-docs#50) is approved. Visual baselines: `e2e/workflows.spec.ts-snapshots`.

WEB-008 workflow editor (DOC-007 08b/08c): `/admin/workflows/:id` is rebuilt with libs/ui. The text pane
shows line numbers and checks as you type (`validateWorkflow`); the side panel describes each step in
words (`editor-view.ts`, no role or event codes). "Test with sample data" stores nothing: unsaved or
live text is checked as a preview, a saved draft without edits is tested in place. Publish needs a
TESTED version or text whose preview passed, and a confirmation; only then is the text stored as a
draft, tested and published. Live wiring of the test to the CORE-016 dry run and runs to CORE-028 follows those stories.
The libs/ui Tabs selected label uses primary-dark for 4.5:1 contrast on the page background.

WEB-007 patients (DOC-007 12, 12b, 12c): `features/patients` holds the Patients list (PAT-S05), the
Register patient drawer (PAT-S01) and Patient details (PAT-S06) on the in-memory patient directory
(`libs/core/patient-directory.ts`, synthetic records only). Viewing needs `PAT.PATIENT.READ`, registering
`PAT.PATIENT.CREATE`. Identity documents (Aadhaar, passport, PAN, ABHA) are not captured in the browser
until the patient service stores them encrypted and masked; the registration fee is read-only and no
payment is recorded from the drawer; a medico-legal case needs the photo and the medico-legal
document. Import patients (PAT-S07, DOC-007 12d) needs `PAT.PATIENT.IMPORT` (demo role
`medical-records`): template, upload, review and import for the selected facility; the CSV is read
by `libs/core/patient-import.ts`, rows with errors or possible duplicates are never imported (restricted
records are never matched, as in registration), the report names rows and fields only, identity number columns are
never read, and nothing is imported without the explicit confirmation. The patient selector
(PAT-S09, DOC-007 12e) is the shared `arkaa-patient-selector` dialog (exported from
`features/patients`) that OPD, billing and pharmacy open: nobody is listed until something is typed,
UHID and mobile match in full only, names from two letters, restricted and inactive records are never listed, mobile
numbers are masked and dues show only when the host passes the billing view permission. Until its
first host screen exists it is shown in the component gallery at `/ui/patient-selector`. The HTTP adapter for CORE-019 replaces the in-memory directory when that story merges.

WEB-029: with `"patients"` in `liveApis` the Patients screens use the patient service: list from
`POST /api/v1/patients/search` (visible patients only, so a new registration is not listed until it is
classified), details from `GET /api/v1/patients/{id}` (the registrar can open an unclassified
registration) and registration with `POST /api/v1/patients`. Registration sends first and last name,
gender, mobile and date of birth only; any other filled field is refused with a message rather than
dropped, and an age without a date of birth is refused. Mobile numbers arrive masked. Import and the
registration fee are not offered on the live service yet. Every refusal of a registration is worded on
screen, and a retry of the same input reuses its request key so it never registers twice. The live list
loads at most 1,000 patients; search and filters on the service side are a follow-up.

WEB-030: `PatientDirectoryApi.search(query, cursor, limit)` returns one page of listable patients
for a search (text, `ALL`/`UHID`/`MOBILE`, status, registered from/to) and the next cursor. The HTTP
adapter sends exactly that page to `POST /api/v1/patients/search` (at most 100 rows, no empty
filters), so the service audits only rows read; the in-memory directory pages by offset. The Patients
list reads page by page through it ("Load more" follows the cursor): the Active and Inactive chips
send the status, "Registered: last 7 days" sends `from`. Chip counts still come from the loaded list.

WEB-031 part 1 (DOC-007 09b-09e) puts the identity providers on Security and sign-in. The single
sign-on section has two switches, "Sign in with your organisation account" (`ssoEnabled`) and "Sign
in with a password" (`localLoginEnabled`); single sign-on needs an enabled provider, and one of the
two must stay on (the service refuses the rest with 422). `IdentityProvidersApi`
(`libs/core/identity-providers.ts`) lists, adds, updates, tests, enables, disables and deletes
providers; `HttpIdentityProvidersApi` calls `/api/v1/identity/providers`. The client secret is
write-only: sent only when typed (a new provider needs one), never read back; the list shows
"secret stored". A new provider is saved disabled and untested; "Test connection" saves pending
changes first and tests only the saved provider; the Enable switch stays locked until a test passed;
a changed type, issuer, client or secret clears the test. Accounts at first sign-in stay off by
default. Without ADMIN.IDENTITY.MANAGE the list is read-only (no add, no row menu, switches locked).
The service keeps no test date, so the chip reads "Test passed" without one. Kit additions: a switch
column in `arkaa-data-table` (`Column.toggle`, `toggled` output; the switch keeps the row's value
until the rows are reloaded), a sub-line under status chips, `arkaa-notice` tones (`success`,
`error`) and a narrow `arkaa-drawer` (`width="narrow"`, 440 px).

WEB-031 part 2 puts the Users screen on the CORE-042 user directory (`HttpUserApi`,
`/api/v1/identity/users`) when "identity" is a live API. The list reads the tenant's users page by
page (50 a page, at most 20 pages), with status ACTIVE, LOCKED or DISABLED from the account state;
the live directory has no pending invitations. Unlock, send password reset, disable and enable call
the account actions and read the user again. "Invite user" creates the account without facility or
role (the service assigns access in a separate audited step) with the work e-mail's local part as
sign-in name; the screen says the account has no access yet instead of dropping the chosen role
silently. Live refusals have their own messages: own account, sessions not ended, setup not
finished, directory unavailable, status filter too broad.

WEB-032 (standard 04, DOC-009) moves sizes, spacing, radius, elevation and motion into
`libs/ui/tokens.css`. Density is a class on `<html>`: `arkaa-compact` (default on pointer devices:
48 px top bar, 224 / 56 px navigation, 32 px items, controls and rows, 13 px body text) or
`arkaa-comfortable` (default on touch: 56 px top bar, 40 px items and rows); `arkaa-text-small` and
`arkaa-text-large` shift the type scale by 1 px. Density and text size change variables only, never
component logic. One `prefers-reduced-motion` block sets every motion token to 0 ms except opacity
(70 ms). The Preferences dialog (avatar menu) saves density, text size and motion per user on the
device only (`DevicePreferenceStore`, IndexedDB key `prefs:<user-id>`); until a user saves, the
device default applies. `DisplayPreferenceLoader` drops a read overtaken by a newer read, a save or
a change of user. `/kit` exists only in development and demo builds: the build constant `ARKAA_KIT`
(angular.json `define`; the image takes `ARKAA_BUILD=demo`) keeps it out of production, and
`pnpm build` checks both outputs (`tools/check-kit-build.mjs`); the
foundations page shows the tokens as they render, and `e2e/kit.spec.ts` keeps its visual baselines
at 1440, 1280, 768 and 390 px in both densities, light and dark, so a token change fails them until
the new baselines are approved.

WEB-033 part 1 (standard 04 §4) gives every `arkaaInput` control the designed states through
`controlClasses()` in `libs/ui/form/field.ts`: density control height, 6 px radius, hover border,
focus as primary border plus a 3 px soft ring drawn with `box-shadow` in 120 ms (the global
`:focus-visible` outline skips `.arkaa-control`, so nothing shifts), an error border and ring,
muted disabled and a borderless read-only (`readonly`) with the same box. Field labels use the
`label` type token and the error line carries an icon. `arkaa-date-input` shows DD-MM-YYYY, masks
typed digits (`05122026` reads `05-12-2026`), opens a CDK overlay calendar (Alt+Down, arrows,
PageUp/PageDown, Enter, Escape, Today) and holds an ISO date; an incomplete or impossible date is
the `date` error. `arkaaAmount` on an input holds rupees as a number and shows Indian grouping
(`12,34,567.50`) once the user leaves it; more than two decimals is the `amount` error. The
gallery page `/kit/forms` shows each state; `e2e/kit-forms.spec.ts` checks the criteria and keeps
its baselines. `arkaa-select` is a select-only combobox over a CDK overlay listbox (32 px
options, eight visible, type-ahead, disabled options skipped); above ten options a search box
inside the list filters by label (labels starting with the text first) and takes keys typed on the
closed select; `multiple` holds a list and shows chips, Backspace removes the last. The value is the
option's `value`, null or a list. Part 3: `arkaa-search-field` (search icon, clear button, Escape
clears); `input[arkaaCheck]` draws native checkboxes and radios as 16 px boxes (tick, indeterminate
dash and radio dot are token images in `tokens.css`, borders in `--color-text-subtle` for 3:1)
inside a `CHOICE_ROW` label of at least 32 px; the switch is 32 x 18 px and moves its knob with
`transform`. `arkaaButton` takes the density control height (`size="compact"` the small one),
adds `tertiary` (text button; `ghost` stays as the same look), darkens filled buttons 6 % on hover
and 10 % pressed, and `busy` hides the content in place (same width), shows a 14 px spinner and
stops further clicks in the capture phase before any screen handler.

WEB-035 part 1 (data grid v2): `arkaa-data-table` takes a `gridId` (screen id). With it the grid
offers A- / A+ (12, 13 or 14 px text with 28, 32 or 36 px compact rows; the default step keeps the
shared dense text) and a resize handle on each header (drag, Left and Right arrows by 16 px,
double-click or Enter to fit; 64 to 640 px). Hidden columns, widths, sort and text step are kept
per user per grid on the device under `grid:<screen-id>:<user-id>` (`libs/ui/table/grid-preferences.ts`;
stored values are checked against the grid's columns on read). The shell layout provides
`GRID_PREFERENCE_SCOPE` with the signed-in user; a grid without a `gridId` or outside the layout
keeps nothing. Grids without a `gridId` render exactly as before.

WEB-034 part 1 (standard 04 §6, §9) keeps drawers and dialogs on the native modal dialog (focus
trap and return of focus to the opener come with it) and adds the panel motion from
`libs/ui/primitives/motion.ts`: drawers slide in from the right and dialogs fade and scale from
0.98 over `--motion-panel` through `@starting-style`, so reduced motion shows them at once; the
scrim is `--color-scrim`. `arkaa-drawer` sits under the top bar of the density, takes `width`
(`wide` 720 px default, `standard` 560 px, `narrow` 440 px) and `dirty`: Escape, Close and a click
on the scrim close it, and while dirty they ask "Discard changes?" (Keep editing returns focus to
the last field). `arkaa-confirm-dialog` adds a `cancelled` output. `Toasts.show(tone, text,
{ undo })` hides success and info after 4 s and warnings after 6 s, keeps errors, shows at most
three, and offers Undo for 8 s that runs once. Toasts render below an open modal drawer (top
layer); screens show their toast after the drawer closes. `/kit/overlays` shows each of them.
`arkaa-menu` enters with `MENU_MOTION` (160 ms fade and 4 px slide, `--motion-base`, 0 ms under
reduced motion); the select list and calendar panels use `POPOVER_MOTION` and tooltips
`TOOLTIP_MOTION`, the same entrance. `arkaaTooltip="Text"` shows a tooltip below a control after
500 ms hover or at once on keyboard focus, and hides it on leave, blur, Escape and press; icon-only
`arkaaButton`s show their label this way instead of the browser `title`. With
`[arkaaTooltipOverflow]="true"` it shows the element's own text, only while cut off (one-line grid
cells, standard 04 §5). Escape anywhere hides a shown tooltip. Known limit: the bubble lets the pointer
through, so it hides when the pointer moves onto it; tooltips hold one-line captions that label
the control or repeat text in the page.

WEB-035 part 2: with a `gridId`, selecting rows replaces the toolbar with the bulk bar ("3 selected",
the screen's `[table-bulk]` actions, Clear), and a footer shows the loaded range against
`TablePage.total` when the source counts matches ("1-50 of 1,234"; without a total only "1-50").

WEB-035 virtual scrolling: a grid renders through the CDK virtual viewport once more than 100 rows
are loaded (`GRID_VIRTUAL_ABOVE`, `libs/ui/table/grid-virtual.ts`), so a long list keeps fewer than
60 row elements in the page; `[virtual]="true"` still turns it on from the first page. When Load
more crosses 100 rows, the row at the top of the view (or the focused row, which keeps the focus)
stays in the same place in the new viewport (`gridAnchor`).
With a `gridId`, clicking a row opens the record (`open`), except a click on a control in the row
or one that ends a text selection (`grid-rows.ts`); a double click opens it once.

WEB-036 part 1 (standard 04 §7): `runExport` in `libs/ui/table/export-job.ts` registers the export
through the `ExportAuditApi` port (`POST /api/v1/audit/exports`; screen, scope, format, filters with
the typed search text and every filter value not named in `recordableFilters` replaced by
`[redacted]`, row count or expected row count; never row data)
before any row is fetched; if that fails nothing is fetched. "All matching rows" pages the screen's
list port at 500 rows with `exportId`, `limit` and the Cancel `signal` on every request, reports progress, stops on
Cancel with no file, and refuses more than 50,000 rows (before registering when the count is
known). Files hold the visible columns in their order, dates DD-MM-YYYY (instants in the facility time
zone, `timeZone`, default Asia/Kolkata), CSV amounts with Indian
grouping, formulas neutralised and masked values as the service sent them. `InMemoryExportAuditApi`
serves the gallery and tests until WEB-037; `workerBuilder` builds the file in a Web Worker. The
export menu, progress and the `CrudPage` template follow in part 2.

WEB-036 record history (standard 04 §6, §8): `libs/ui/record/record-history.ts` holds the
`RecordHistoryApi` port (audit contract `recordHistory`, 50 events per page, newest first) with
`InMemoryRecordHistoryApi` until WEB-037. `historyEntries(events, timeZone)` turns events into
History tab entries: DD-MM-YYYY HH:mm in the facility time zone, who (or "System"), Created,
Changed, Deactivated, Reactivated, Deleted, Printed, Exported or Signed, changed fields as
"Name: old -> new", a masked field only as "Mobile changed", Import and System labels and the
reason. Views, sign-ins and emergency access are not History tab entries (audit log only).
`recordFooter` writes "Created by A on ... · Last changed by B on ...".

WEB-036 record actions (standard 04 §6, build documents §3.4): `saveOutcome(save)` in
`libs/ui/record/record-actions.ts` turns a create or update call into what the drawer shows:
saved; invalid with server field messages keyed by control name (JSON pointers use their last
part, first message per field) and the form message; conflict with the service text and "Reload to
see the changes." (the input is kept); or one safe message (never raw error text).
`afterSave(mode, andAnother)` clears the form only for Save and add another on Add.
`deactivateWithUndo` deactivates after the screen's confirmation, reloads, and shows "<Name>
deactivated" with the 8 s Undo that reactivates once; a failed deactivation shows the service
message without Undo, and a failed Undo says so and leaves the record deactivated.

WEB-036 export menu: `arkaa-export-menu` (`libs/ui/table/export-menu.ts`) offers Current page,
Selected rows (when any) and All matching rows (with a list `source` and a known `total`), each as
CSV or Excel (.xlsx); it is hidden unless `permitted` (the screen's `.EXPORT` permission). "All
matching" shows an "Exporting" dialog with "500 of 1,234 rows", a progress bar and Cancel (Escape
cancels too); the file is built in a Web Worker (`export.worker.ts`, file writers only) and
downloads only when complete. Toasts: "Exported 1,234 rows", "Export cancelled. Nothing was
downloaded.", more than 50,000 rows asks to narrow the filters, an audit refusal says the user has
no permission. Needs an `ExportAuditApi` provider. `/kit/export` shows it on 1,234 synthetic wards.
Menus size to their labels (at most 320 px) instead of wrapping them.

WEB-037 audit adapters: `libs/ui/record/audit-http.ts` holds `HttpRecordHistoryApi`,
`HttpAuditLogApi` and `HttpExportAuditApi` on the CORE-047 audit service (`/api/v1/audit/...`);
`AuditLogApi` (`audit-log.ts`) searches UTC dates, both ends included, at most 92 days, default
the last 7 days, and refuses a bad range before calling. Served events are checked: a change
without `masked: false` is treated as masked and keeps no value; unknown actions are skipped. No
visible history (404) is an empty history; 401/403, 400 and other answers become `AuditRefused`
(`not-allowed`, `invalid`, `unavailable`); an export registration without an export id fails, so
nothing is fetched. The shell's `AUDIT_ROUTE_PROVIDERS` (`src/app/core/audit`) use them when
`/assets/config.json` lists `"audit"` in `liveApis`, otherwise empty in-memory adapters.

WEB-035 grid states (`libs/ui/table/grid-states.ts`): a grid without rows shows, in this order, the
error with Try again, 8 skeleton rows at row height while loading, "No matching rows" with Clear
filters when search text or a filter narrows the list (Clear filters empties the grid's own search and filters, never projected toolbar fields, and reloads), or
`emptyText` (default "No records yet") naming what is missing.
Grid row keys (`grid-keys.ts`): on a focused row Ctrl+A (Cmd+A) selects the loaded page in a
multi-select grid and Escape clears the selection; with nothing selected Escape is left to the
drawer or dialog around the grid.
Export start and the export id: a registration that fails or is refused throws `ExportNotStarted`
and the menu says "Export could not start. Try again." (nothing about permissions is revealed);
a later failure says "Could not export. Try again.". A screen's list port sends
`ExportPageQuery.exportId` as the `X-Export-Id` header on each page request; the serving services
check it and audit the returned ids under it (CORE-049, arkaa-platform#114).
Live export pages: `HttpOrganisationApi.exportFacilities`, `HttpUserApi.exportUsers` and
`HttpPatientDirectory.exportPatients` (search body, at most 100 a page) read one
page with `X-Export-Id` and the export's Cancel signal (`HttpCall.signal`; `httpClientSend` rejects
with an `AbortError` and stops the request). Users page by page number as the cursor, at most 50 a
page (the service maximum); the role and one-letter text filters are applied in the browser as on
the screen. A missing or malformed export id is refused before any call; a refused page throws
and returns no rows. Screens use them as the export `source` when they adopt the CRUD template.

Export screens: `exportScreen(screenId, entityType)` takes a record type code of the audit
mapping (`DEPARTMENT`, `WARD`, `PATIENT`, `AUDIT_EVENT`, ...) and sets the module code the audit
service checks the `.EXPORT` permission under (`TEN`, `PAT`, `AUD`, ...); `EXPORT_MODULES` lists
them. A free-text type such as `Department` is refused by the audit service.
