import { provideHttpClient } from '@angular/common/http';
import { InjectionToken } from '@angular/core';

export { buildMenu, type MenuItem } from './menu';
export { FacilityStore, type Facility } from './facility';
export {
  readClaims,
  SessionApi,
  MockSessionApi,
  type SessionInfo,
  type UserClaims,
} from './session';
export { withArkaaHeaders, type RequestContext } from './headers';
export { PatientBannerSlot } from './patient-banner';

export const provideArkaaHttp = () => provideHttpClient();
export const AUTHENTICATED = new InjectionToken<() => boolean>('Arkaa authentication state');
export const TENANT_ID = new InjectionToken<() => string | null>('Arkaa active tenant ID');
