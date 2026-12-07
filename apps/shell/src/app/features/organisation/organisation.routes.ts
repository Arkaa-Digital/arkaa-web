import { InMemoryOrganisationStructureApi, OrganisationStructureApi } from '@arkaa/core';
import { DepartmentsStore, WardsStore } from './data-access';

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
