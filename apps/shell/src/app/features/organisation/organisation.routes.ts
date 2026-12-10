import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_BASE_URL,
  HttpOrganisationApi,
  httpClientSend,
  InMemoryOrganisationApi,
  isLiveApi,
  InMemoryOrganisationStructureApi,
  OrganisationApi,
  OrganisationStructureApi,
} from '@arkaa/core';
import { DepartmentsStore, FacilitiesStore, WardsStore } from './data-access';

/**
 * TEN-S01/S02: the organisation service (CORE-006) when the runtime config lists "organisation"
 * in liveApis (WEB-005), otherwise the in-memory adapter with synthetic data.
 */
export function organisationApi(): OrganisationApi {
  if (!isLiveApi('organisation')) return new InMemoryOrganisationApi();
  return new HttpOrganisationApi(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

export const ORGANISATION_ROUTE_PROVIDERS = [
  { provide: OrganisationApi, useFactory: organisationApi },
  FacilitiesStore,
];

export const organisationPage = () => import('./feature-organisation').then((m) => m.Organisation);

/** Organisation domain route providers; the store lives and dies with its route (standard §4). */
export const DEPARTMENTS_ROUTE_PROVIDERS = [
  { provide: OrganisationStructureApi, useClass: InMemoryOrganisationStructureApi },
  DepartmentsStore,
];

export const departmentsPage = () => import('./feature-departments').then((m) => m.Departments);

export const WARDS_ROUTE_PROVIDERS = [
  { provide: OrganisationStructureApi, useClass: InMemoryOrganisationStructureApi },
  WardsStore,
];

export const wardsPage = () => import('./feature-wards').then((m) => m.WardSetup);
