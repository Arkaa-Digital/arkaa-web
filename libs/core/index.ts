import {
  HttpClient,
  type HttpInterceptorFn,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { inject, type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  AbstractSecurityStorage,
  authInterceptor,
  LogLevel,
  provideAuth,
  withAppInitializerAuthCheck,
} from 'angular-auth-oidc-client';
import { withArkaaHeaders } from './headers';
import { API_INTERCEPTORS } from './http-chain';
import { SessionApi } from './session';
import { HttpSessionApi } from './session-http';
import { HttpFacilitySelectionApi } from './facility-selection-http';
import { httpClientSend } from './organisation-http';
import { isLiveApi } from './runtime-config';
import { API_BASE_URL, FACILITY_SELECTION, ShellSession } from './shell-session';
import { TokenMemoryStorage } from './token-storage';

export { buildMenu, type MenuItem } from './menu';
export { FacilityStore, type Facility } from './facility';
export {
  readClaims,
  SessionApi,
  MockSessionApi,
  type SessionInfo,
  type UserClaims,
} from './session';
export { withArkaaHeaders } from './headers';
export { TokenMemoryStorage } from './token-storage';
export { API_INTERCEPTORS } from './http-chain';
export {
  AppError,
  type AppErrorKind,
  errorInterceptor,
  type FieldError,
  toAppError,
} from './http-errors';
export {
  CONNECTIVITY,
  LoadingIndicator,
  loadingInterceptor,
  offlineInterceptor,
  REQUEST_TIMEOUT_MS,
  resilienceInterceptor,
  retryDelay,
} from './http-resilience';
export { refreshOn401Interceptor, TokenRefresh } from './token-refresh';
export { API_BASE_URL, FACILITY_SELECTION, ShellSession } from './shell-session';
export { PatientBannerSlot } from './patient-banner';
export { DraftStore, type Drafts, IdleTimer, idleMinutes, type IdleSetting } from './idle';
export { DRAFT_STORAGE, IDLE_SETTING, IdleSession } from './idle-session';
export { type ScreenShortcuts, type ShellShortcutActions, ShortcutMap } from './shortcuts';
export { ShellShortcuts } from './shell-shortcuts';
export { CONNECTION_SOURCE, ConnectionStatus } from './connection-status';
export {
  isLiveApi,
  loadRuntimeConfig,
  parseRuntimeConfig,
  type RuntimeConfig,
  runtimeConfig,
  RuntimeConfigError,
} from './runtime-config';

export interface ArkaaAuthConfig {
  /** Keycloak realm issuer, e.g. http://localhost:8080/realms/arkaa-dev */
  authority: string;
  /** Public OIDC client with standard flow and PKCE (S256). */
  clientId: string;
  apiBaseUrl: string;
}

export const arkaaHeadersInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(ShellSession);
  return next(
    withArkaaHeaders(request, {
      apiBaseUrl: inject(API_BASE_URL),
      tenantId: session.user()?.tenantId ?? null,
      facilityId: session.facilities.current()?.id ?? null,
    }),
  );
};

/** OIDC Authorization Code + PKCE sign-in, API headers and the session from GET /api/v1/me. */
export function provideArkaaAuth(config: ArkaaAuthConfig): EnvironmentProviders {
  const origin = window.location.origin;
  return makeEnvironmentProviders([
    provideAuth(
      {
        config: {
          authority: config.authority,
          clientId: config.clientId,
          redirectUrl: origin,
          postLogoutRedirectUri: origin,
          scope: 'openid profile',
          responseType: 'code',
          silentRenew: true,
          useRefreshToken: true,
          autoUserInfo: false,
          secureRoutes: [config.apiBaseUrl],
          logLevel: LogLevel.Warn,
        },
      },
      withAppInitializerAuthCheck(),
    ),
    // Access and refresh tokens stay in memory; only redirect flow data reaches session storage.
    {
      provide: AbstractSecurityStorage,
      useFactory: () => new TokenMemoryStorage(sessionStorage),
    },
    // Frontend standard §5.1 order: token, correlation and idempotency headers, then the API
    // chain (typed errors, offline, progress, timeout and retries closest to the network).
    provideHttpClient(
      withInterceptors([authInterceptor(), arkaaHeadersInterceptor, ...API_INTERCEPTORS]),
    ),
    { provide: API_BASE_URL, useValue: config.apiBaseUrl },
    {
      // WEB-023: the session comes from GET /api/v1/me (CORE-034).
      provide: SessionApi,
      useFactory: () => {
        const http = inject(HttpClient);
        return new HttpSessionApi((url) => http.get<unknown>(url), config.apiBaseUrl);
      },
    },
    {
      // WEB-005: facility selection and permissions from the auth service (CORE-007) when the
      // runtime config lists "auth" in liveApis; otherwise the GET /api/v1/me permissions apply.
      provide: FACILITY_SELECTION,
      useFactory: () =>
        isLiveApi('auth')
          ? new HttpFacilitySelectionApi(httpClientSend(inject(HttpClient)), config.apiBaseUrl)
          : null,
    },
  ]);
}
export {
  canViewRemote,
  licensedRemotes,
  MockRemoteManifestApi,
  provideArkaaRemotes,
  REMOTE_LOADER,
  type RemoteLoader,
  RemoteManifestApi,
  type RemoteModule,
  RemoteRegistry,
  remoteMenu,
  withRemoteRoutes,
} from './remotes';
export {
  type Contact,
  FACILITY_TYPES,
  facilityToday,
  type FacilityRecord,
  type FacilityType,
  type FieldErrors,
  InMemoryOrganisationApi,
  isGstin,
  type NabhStatus,
  type NewFacility,
  OrganisationApi,
  OrganisationError,
  type OrganisationErrorCode,
  type ProfileInput,
  type TenantProfile,
  validateFacility,
  validateProfile,
} from './organisation';
export { localDate } from './local-date';
export {
  type AccountAction,
  type AccountAuditEntry,
  accountActions,
  canSignIn,
  InMemoryUserApi,
  ROLE_CODES,
  type Invite,
  UserApi,
  UserError,
  type UserErrorCode,
  type UserQuery,
  type UserStatus,
  type UserSummary,
} from './users';
export {
  GlobalIndicatorApi,
  GlobalIndicatorError,
  type GlobalIndicatorErrorCode,
  type IndicatorDetail,
  type IndicatorSummary,
  indicatorErrorText,
  type IndicatorValue,
  InMemoryGlobalIndicatorApi,
  moveCode,
  type NewIndicatorValue,
} from './global-indicators';
export {
  checkPermission,
  holdsAdmin,
  InMemoryRoleApi,
  type PermissionEntry,
  RoleApi,
  type RoleDetail,
  RoleError,
  type RoleErrorCode,
  type RoleSummary,
} from './roles';
export {
  InMemoryNumberSeriesApi,
  type NewNumberSeries,
  type NumberSeries,
  NumberSeriesApi,
  NumberSeriesError,
  type NumberSeriesErrorCode,
  patternIssues,
  RESET_RULES,
  type ResetRule,
} from './number-series';
export {
  editText,
  type EffectiveSetting,
  formatSetting,
  type OverrideChange,
  type OverrideLevel,
  resolveEffective,
  saveErrorText,
  SettingsApi,
  SettingsError,
  type SettingDetail,
  type SettingKey,
  type SettingOverride,
  type SettingScope,
  type SettingValue,
  validateSetting,
} from './settings';
export { InMemorySettingsApi, SETTING_CATALOG } from './settings-memory';
export { HttpSettingsApi, settingsSessionScope, type SettingsSessionScope } from './settings-http';
export {
  validateWorkflow,
  WorkflowApi,
  WorkflowError,
  type WorkflowErrorCode,
  type WorkflowIssue,
  type WorkflowStatus,
  type WorkflowSummary,
  type WorkflowTemplate,
  type WorkflowVersion,
} from './workflows';
export { InMemoryWorkflowApi } from './workflows-memory';
export {
  InMemoryRunMonitorApi,
  maskPayload,
  RunMonitorApi,
  RunMonitorError,
  type RunDetail,
  type RunMonitorErrorCode,
  type RunStatus,
  type RunStep,
  type RunSummary,
} from './run-monitor';
export {
  InMemoryTaskInboxApi,
  TaskInboxApi,
  TaskInboxError,
  type TaskAction,
  type TaskActor,
  type TaskInboxErrorCode,
  type TaskStatus,
  type WorkflowTask,
} from './task-inbox';
export { HttpTaskInboxApi } from './task-inbox-http';
export * from './organisation-structure';
export * from './organisation-http';
export * from './global-indicators-http';
export * from './pipelines-http';
export * from './run-monitor-http';
export * from './patient-directory-http';
export * from './patient-documents';
export * from './patient-documents-http';
export { HttpIdentitySettingsApi } from './identity-settings-http';
export { HttpIdentityProvidersApi } from './identity-providers-http';
export { HttpUserApi } from './users-http';
export * from './identity-providers';
export {
  type FacilitySelection,
  FacilitySelectionError,
  type FacilitySelectionErrorCode,
  HttpFacilitySelectionApi,
} from './facility-selection-http';
export {
  IDENTITY_DEFAULTS,
  IdentitySettingsApi,
  IdentitySettingsError,
  InMemoryIdentitySettingsApi,
  NO_SIGN_IN,
  PASSWORD_LIMITS,
  validateIdentitySettings,
  type IdentityChange,
  type IdentityErrors,
  type IdentityField,
  type IdentitySettings,
  type IdentitySettingsDetail,
} from './identity-settings';
export {
  abhaDigits,
  type BloodGroup,
  InMemoryPatientDirectory,
  PATIENT_PAGE_SIZE,
  PatientDirectoryApi,
  type PatientPage,
  type PatientSearch,
  PatientDirectoryError,
  type PatientDirectoryErrorCode,
  type PatientGender,
  type PatientTitle,
  type PatientAddress,
  type MaritalStatus,
  type RelationType,
  type PatientRegistration,
  type PatientSummary,
  type PatientImportResult,
} from './patient-directory';
export {
  IMPORT_MAX_ROWS,
  IMPORT_TEMPLATE_HEADERS,
  type ImportPreview,
  type ImportProblem,
  PatientImportFileError,
  importTemplateCsv,
} from './patient-import';
