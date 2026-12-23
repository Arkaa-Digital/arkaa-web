import { InMemoryPatientDirectory, PatientDirectoryApi } from '@arkaa/core';
import { PatientDirectoryStore } from './data-access';

/** PAT-S01 providers: in memory until CORE-019 merges (WEB-007); the store lives with the route. */
export const PATIENTS_ROUTE_PROVIDERS = [
  { provide: PatientDirectoryApi, useFactory: () => new InMemoryPatientDirectory() },
  PatientDirectoryStore,
];

export const patientsPage = () => import('./feature-patients').then((m) => m.PatientsPage);

export const patientDetailsPage = () =>
  import('./feature-patients/patient-details.page').then((m) => m.PatientDetailsPage);
