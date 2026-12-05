import { provideHttpClient } from '@angular/common/http';
import { InjectionToken } from '@angular/core';

export const provideArkaaHttp = () => provideHttpClient();
export const AUTHENTICATED = new InjectionToken<() => boolean>('Arkaa authentication state');
export const TENANT_ID = new InjectionToken<() => string | null>('Arkaa active tenant ID');
