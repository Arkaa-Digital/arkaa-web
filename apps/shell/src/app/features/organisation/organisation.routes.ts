import {
  InMemoryOrganisationApi,
  InMemoryOrganisationStructureApi,
  OrganisationApi,
  OrganisationStructureApi,
} from '@arkaa/core';
import { DepartmentsStore, FacilitiesStore, WardsStore } from './data-access';

/** TEN-S01/S02; WEB-005 swaps in the HTTP adapter from CORE-006. */
export const ORGANISATION_ROUTE_PROVIDERS = [
  { provide: OrganisationApi, useClass: InMemoryOrganisationApi },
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
