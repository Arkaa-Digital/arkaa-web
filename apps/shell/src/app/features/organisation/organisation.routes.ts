import { InMemoryOrganisationStructureApi, OrganisationStructureApi } from '@arkaa/core';
import { DepartmentsStore } from './data-access';

/** Organisation domain route providers; the store lives and dies with its route (standard §4). */
export const DEPARTMENTS_ROUTE_PROVIDERS = [
  { provide: OrganisationStructureApi, useClass: InMemoryOrganisationStructureApi },
  DepartmentsStore,
];

export const departmentsPage = () => import('./feature-departments').then((m) => m.Departments);
