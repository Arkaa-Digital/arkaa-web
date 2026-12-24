import type {
  BloodGroup,
  MaritalStatus,
  PatientAddress,
  PatientDirectoryErrorCode,
  PatientGender,
  PatientRegistration,
  PatientSummary,
  PatientTitle,
  RelationType,
} from '@arkaa/core';
import { ageSexText, bloodGroupText } from './patients-view';

/** Raw values of the Register patient form (DOC-007 12b); everything is text until submitted. */
export interface RegisterPatientForm {
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  ageYears: string;
  primaryMobile: string;
  email: string;
  bloodGroup: string;
  title: string;
  middleName: string;
  maritalStatus: string;
  relationType: string;
  relationName: string;
  secondaryMobile: string;
  guardianName: string;
  addressLine: string;
  area: string;
  villageTown: string;
  district: string;
  state: string;
  pincode: string;
  nationality: string;
  motherTongue: string;
  occupation: string;
  allergies: string;
  emergency: boolean;
  medicoLegal: boolean;
  vip: boolean;
  permanentAddressSameAsPresent: boolean;
}

const GROUPS: BloodGroup[] = [
  'A_POS',
  'A_NEG',
  'B_POS',
  'B_NEG',
  'AB_POS',
  'AB_NEG',
  'O_POS',
  'O_NEG',
];

export const BLOOD_GROUP_OPTIONS: { value: BloodGroup | ''; label: string }[] = [
  { value: '', label: 'Not recorded' },
  ...GROUPS.map((g) => ({ value: g, label: bloodGroupText(g) })),
];

/** No default gender: the user chooses one (design 12b, "No default: choose one"). */
export const GENDER_OPTIONS: { value: PatientGender; label: string }[] = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];

const text = (v: string) => v.trim() || null;

/** Registration sheet options (registration-screen.csv); a title never changes the gender. */
export const TITLE_OPTIONS: { value: PatientTitle | ''; label: string }[] = [
  { value: '', label: 'Select' },
  { value: 'MR', label: 'Mr' },
  { value: 'MRS', label: 'Mrs' },
  { value: 'MS', label: 'Ms' },
  { value: 'MASTER', label: 'Master' },
  { value: 'BABY', label: 'Baby' },
  { value: 'DR', label: 'Dr' },
];

export const MARITAL_STATUS_OPTIONS: { value: MaritalStatus | ''; label: string }[] = [
  { value: '', label: 'Not recorded' },
  { value: 'SINGLE', label: 'Single' },
  { value: 'MARRIED', label: 'Married' },
  { value: 'DIVORCED', label: 'Divorced' },
  { value: 'WIDOWED', label: 'Widowed' },
  { value: 'SEPARATED', label: 'Separated' },
];

/** States and union territories of India; no default, the user chooses one. */
const STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const STATE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Select' },
  ...STATES.map((name) => ({ value: name, label: name })),
];

export const RELATION_OPTIONS: { value: RelationType | ''; label: string }[] = [
  { value: '', label: 'Select' },
  { value: 'S_O', label: 'S/O' },
  { value: 'D_O', label: 'D/O' },
  { value: 'W_O', label: 'W/O' },
  { value: 'C_O', label: 'C/O' },
];

/** Clinical flags of design 12b, in its order and words; none is ticked by default. */
export const CLINICAL_FLAGS: {
  control: 'emergency' | 'medicoLegal' | 'vip';
  label: string;
  hint: string | null;
}[] = [
  { control: 'emergency', label: 'Emergency', hint: null },
  {
    control: 'medicoLegal',
    label: 'Medico-legal case',
    hint: 'Makes the photo and the medico-legal document mandatory',
  },
  {
    control: 'vip',
    label: 'VIP',
    hint: 'Hidden from lists; opened by UHID by staff with the restricted-records permission',
  },
];

function toAddress(f: RegisterPatientForm): PatientAddress | null {
  const address = {
    line: text(f.addressLine),
    area: text(f.area),
    villageTown: text(f.villageTown),
    district: text(f.district),
    state: text(f.state),
    pincode: text(f.pincode),
  };
  return Object.values(address).some((v) => v !== null) ? address : null;
}

/** The registration sent to the patient master; the date of birth wins over the age. */
export function toRegistration(
  f: RegisterPatientForm,
  allowDuplicate: boolean,
): PatientRegistration {
  const dateOfBirth = text(f.dateOfBirth);
  const age = text(f.ageYears);
  return {
    firstName: f.firstName.trim(),
    lastName: text(f.lastName),
    gender: f.gender as PatientGender,
    dateOfBirth,
    ageYears: dateOfBirth || age === null ? null : Number(age),
    primaryMobile: f.primaryMobile.replace(/\D/g, ''),
    email: text(f.email),
    bloodGroup: (text(f.bloodGroup) as BloodGroup | null) ?? null,
    title: (text(f.title) as PatientTitle | null) ?? null,
    middleName: text(f.middleName),
    maritalStatus: (text(f.maritalStatus) as MaritalStatus | null) ?? null,
    relationType: (text(f.relationType) as RelationType | null) ?? null,
    relationName: text(f.relationName),
    secondaryMobile: text(f.secondaryMobile.replace(/\D/g, '')),
    guardianName: text(f.guardianName),
    address: toAddress(f),
    nationality: text(f.nationality),
    motherTongue: text(f.motherTongue),
    occupation: text(f.occupation),
    allergies: text(f.allergies),
    emergency: f.emergency,
    medicoLegal: f.medicoLegal,
    vip: f.vip,
    permanentAddressSameAsPresent: f.permanentAddressSameAsPresent,
    allowDuplicate,
  };
}

const MESSAGES: Record<PatientDirectoryErrorCode, string> = {
  'first-name-required': 'Enter the first name',
  'mobile-invalid': 'Enter a 10 digit mobile number starting with 6, 7, 8 or 9',
  'age-required': 'Enter the date of birth or the age in years',
  'date-of-birth-future': 'The date of birth cannot be in the future',
  'possible-duplicate': 'This may be an existing patient: check the record or register anyway',
  'medico-legal-evidence-required':
    'A medico-legal case needs the patient photo and the medico-legal document',
  'field-not-kept':
    'Only name, gender, date of birth and mobile can be saved yet: clear the other fields to register',
  'date-of-birth-required': 'Enter the date of birth',
  'no-uhid-series': 'This facility has no UHID series yet; ask an administrator to set one up',
  'not-allowed': 'You are not allowed to register patients at this facility',
  'not-registered':
    'The patient may not have been registered; press Register again to retry safely',
  'details-refused':
    'Check the name, mobile and date of birth: the patient service did not accept them',
  'already-registered':
    'A patient with the same identity number is already registered; ask a supervisor',
};

export function registrationMessage(code: PatientDirectoryErrorCode): string {
  return MESSAGES[code];
}

/** "UHID 100322, Imran Shaikh, 58 Y / M has the same mobile number." */
export function duplicateNotice(existing: PatientSummary | null, now = new Date()): string {
  if (!existing) return 'A patient with the same mobile number and name exists.';
  const name = [existing.firstName, existing.lastName].filter(Boolean).join(' ');
  return `UHID ${existing.uhid}, ${name}, ${ageSexText(existing, now)} has the same mobile number.`;
}

/** What a duplicate confirmation is bound to: the first name and mobile number shown in the notice. */
export function duplicateKey(f: Pick<RegisterPatientForm, 'firstName' | 'primaryMobile'>): string {
  return `${f.firstName.trim().toLowerCase()}|${f.primaryMobile.replace(/\D/g, '')}`;
}

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/**
 * Registration fee lines of design 12b, read-only (owner-delegated decision, WEB-007): the fee
 * comes from billing settings, a discount needs a billing officer's approval and no payment is
 * recorded from the drawer.
 */
export function registrationFeeLines(fee: number | null): {
  fee: string;
  discount: string;
  netPayable: string;
} {
  const amount = fee === null ? 'Not set' : `₹ ${rupees.format(fee)}`;
  return { fee: amount, discount: '₹ 0', netPayable: amount };
}

/** Document type offered for the medico-legal case document. */
export const MEDICO_LEGAL_DOCUMENT_TYPES = [
  { code: 'MEDICO_LEGAL', label: 'Medico-legal document' },
];

/** What a medico-legal registration has attached: the photo and at least one document file. */
export function medicoLegalEvidence(
  photo: File | null,
  documents: { file: File | null }[] | null,
): { photoAttached: boolean; medicoLegalDocumentAttached: boolean } {
  return {
    photoAttached: photo !== null,
    medicoLegalDocumentAttached: (documents ?? []).some((d) => d.file !== null),
  };
}
