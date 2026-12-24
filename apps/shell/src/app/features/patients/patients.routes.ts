import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_BASE_URL,
  HttpPatientDirectory,
  httpClientSend,
  InMemoryPatientDirectory,
  isLiveApi,
  PatientDirectoryApi,
} from '@arkaa/core';
import { PatientDirectoryStore } from './data-access';

/** The patient service when the runtime config lists "patients" (WEB-029), otherwise in memory. */
export function patientDirectoryApi(): PatientDirectoryApi {
  if (!isLiveApi('patients')) return new InMemoryPatientDirectory();
  return new HttpPatientDirectory(httpClientSend(inject(HttpClient)), inject(API_BASE_URL));
}

/** PAT-S01 providers; the store lives with the route. */
export const PATIENTS_ROUTE_PROVIDERS = [
  { provide: PatientDirectoryApi, useFactory: patientDirectoryApi },
  PatientDirectoryStore,
];

export const patientsPage = () => import('./feature-patients').then((m) => m.PatientsPage);

export const patientDetailsPage = () =>
  import('./feature-patients/patient-details.page').then((m) => m.PatientDetailsPage);

/** Gallery entry for the shared patient selector (PAT-S09), under /ui. */
export const patientSelectorGalleryPage = () =>
  import('./feature-patients/patient-selector-gallery.page').then(
    (m) => m.PatientSelectorGalleryPage,
  );
