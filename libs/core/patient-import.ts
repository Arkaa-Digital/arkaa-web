import type {
  BloodGroup,
  PatientGender,
  PatientRegistration,
  PatientSummary,
} from './patient-directory';

/** Columns of the import template (design 12d), in order. Identity numbers are not part of it. */
export const IMPORT_TEMPLATE_HEADERS = [
  'First name',
  'Last name',
  'Gender',
  'Date of birth',
  'Age',
  'Primary mobile',
  'Email',
  'Blood group',
  'Pincode',
] as const;

type TemplateField = (typeof IMPORT_TEMPLATE_HEADERS)[number];

const REQUIRED: readonly TemplateField[] = ['First name', 'Gender', 'Primary mobile'];
/** Identity numbers are never read from files (owner-delegated decision on WEB-007). */
const IDENTITY_COLUMNS = new Set(['aadhaar', 'aadhar', 'pan', 'passport', 'abha']);
export const IMPORT_MAX_ROWS = 5000;

/** One problem in one row; never a value from an existing patient record. */
export interface ImportProblem {
  /** Spreadsheet row number: the header is row 1. */
  row: number;
  field: TemplateField;
  problem: string;
}

export interface ImportPreview {
  fileName: string;
  totalRows: number;
  ready: PatientRegistration[];
  /** Rows with at least one problem other than a possible duplicate. */
  errors: number;
  duplicates: number;
  problems: ImportProblem[];
  /** Identity number columns found in the file and not read. */
  ignoredColumns: string[];
}

/** The whole file cannot be read; nothing in it is imported. */
export class PatientImportFileError extends Error {}

interface CsvRecord {
  /** Spreadsheet row number of the record, counting blank rows: the header is row 1. */
  row: number;
  cells: string[];
}

/**
 * RFC 4180 records: quoted cells, doubled quotes, CRLF or LF. Blank records are dropped but still
 * counted, so row numbers match the spreadsheet. A quote inside an unquoted cell is literal; an
 * unterminated quoted cell refuses the file.
 */
function parseRecords(text: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let count = 0;
  const src = text.replace(/^\uFEFF/, '');
  const endRow = () => {
    row.push(cell);
    count++;
    if (row.some((c) => c.trim() !== '')) records.push({ row: count, cells: row });
    row = [];
    cell = '';
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      endRow();
    } else cell += ch;
  }
  if (quoted) throw new PatientImportFileError('The file has a quoted cell that is never closed.');
  if (cell !== '' || row.length) endRow();
  return records;
}

/** RFC 4180 CSV rows without blank rows. */
export function parseCsv(text: string): string[][] {
  return parseRecords(text).map((r) => r.cells);
}

/** The downloadable template: the header row only. */
export function importTemplateCsv(): string {
  return `${IMPORT_TEMPLATE_HEADERS.join(',')}\r\n`;
}

const norm = (header: string) => header.trim().toLowerCase().replace(/\s+/g, ' ');

const GENDERS: Record<string, PatientGender> = {
  male: 'MALE',
  m: 'MALE',
  female: 'FEMALE',
  f: 'FEMALE',
  other: 'OTHER',
  o: 'OTHER',
};

function bloodGroup(value: string): BloodGroup | null {
  const m = /^(ab|a|b|o)(\+|-|pos|neg|positive|negative)$/.exec(
    value.toLowerCase().replace(/\s+/g, ''),
  );
  if (!m) return null;
  const rh = m[2] === '+' || m[2]?.startsWith('pos') ? 'POS' : 'NEG';
  return `${m[1]?.toUpperCase()}_${rh}` as BloodGroup;
}

/** DD/MM/YYYY or YYYY-MM-DD to an ISO date, or null when it is not a real date. */
function isoDate(value: string): string | null {
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const [y, m, d] = dmy
    ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])]
    : ymd
      ? [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])]
      : [0, 0, 0];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (!y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

const localIso = (now: Date) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

const dupKey = (firstName: string, mobile: string) => `${firstName.trim().toLowerCase()}|${mobile}`;

/**
 * Checks a CSV file against the template and the registration rules. Rows with errors or that
 * match a patient the user may see are left out (restricted records are never matched, as in
 * registration, so the report never reveals them); the report names rows
 * and fields only.
 */
export function previewImport(
  text: string,
  fileName: string,
  existing: readonly PatientSummary[],
  now = new Date(),
): ImportPreview {
  const [head, ...rows] = parseRecords(text);
  const header = head?.cells ?? [];
  if (rows.length === 0) throw new PatientImportFileError('The file has no rows to import.');
  if (rows.length > IMPORT_MAX_ROWS)
    throw new PatientImportFileError(
      `The file has more than ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows; split it and import each part.`,
    );
  const index = new Map<TemplateField, number>();
  const ignoredColumns: string[] = [];
  header.forEach((h, i) => {
    const name = norm(h);
    if (IDENTITY_COLUMNS.has(name)) ignoredColumns.push(h.trim());
    const field = IMPORT_TEMPLATE_HEADERS.find((f) => norm(f) === name);
    if (field && !index.has(field)) index.set(field, i);
  });
  const missing = REQUIRED.find((f) => !index.has(f));
  if (missing)
    throw new PatientImportFileError(
      `The file does not match the template: the ${missing} column is missing.`,
    );

  const known = new Set(
    existing.filter((p) => !p.restricted).map((p) => dupKey(p.firstName, p.primaryMobile)),
  );
  const seen = new Map<string, number>();
  const today = localIso(now);
  const preview: ImportPreview = {
    fileName,
    totalRows: rows.length,
    ready: [],
    errors: 0,
    duplicates: 0,
    problems: [],
    ignoredColumns,
  };

  rows.forEach(({ cells, row: rowNo }) => {
    const get = (f: TemplateField) => (cells[index.get(f) ?? -1] ?? '').trim();
    const problems: ImportProblem[] = [];
    const fail = (field: TemplateField, problem: string) =>
      problems.push({ row: rowNo, field, problem });

    const firstName = get('First name');
    if (!firstName) fail('First name', 'Missing');

    const genderText = get('Gender');
    const gender = GENDERS[genderText.toLowerCase()];
    if (!genderText) fail('Gender', 'Missing; choose Male, Female or Other');
    else if (!gender) fail('Gender', `${genderText} is not Male, Female or Other`);

    const dobText = get('Date of birth');
    const ageText = get('Age');
    const dateOfBirth = dobText ? isoDate(dobText) : null;
    if (dobText && !dateOfBirth) fail('Date of birth', `${dobText} is not a date`);
    else if (dateOfBirth && dateOfBirth > today)
      fail('Date of birth', `${dobText} is in the future`);
    else if (!dobText && !ageText)
      fail('Date of birth', 'Missing; enter the date of birth or the age');
    const ageOk = /^\d{1,3}$/.test(ageText) && Number(ageText) <= 130;
    if (ageText && !dobText && !ageOk)
      fail('Age', `${ageText} must be a whole number of years from 0 to 130`);

    const mobileText = get('Primary mobile');
    const mobile = mobileText.replace(/[\s-]/g, '');
    if (!mobile) fail('Primary mobile', 'Missing');
    else if (!/^\d+$/.test(mobile)) fail('Primary mobile', `${mobileText} is not a mobile number`);
    else if (mobile.length !== 10)
      fail('Primary mobile', `${mobile.length} digits; must be 10 digits`);
    else if (!/^[6-9]/.test(mobile)) fail('Primary mobile', 'Must start with 6, 7, 8 or 9');

    const email = get('Email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail('Email', `${email} is not an email address`);

    const groupText = get('Blood group');
    const group = groupText ? bloodGroup(groupText) : null;
    if (groupText && !group) fail('Blood group', `${groupText} is not a blood group`);

    const pincode = get('Pincode');
    if (pincode && !/^\d{6}$/.test(pincode)) fail('Pincode', `${pincode} must be 6 digits`);

    if (problems.length) {
      preview.errors++;
      preview.problems.push(...problems);
      return;
    }
    const key = dupKey(firstName, mobile);
    const earlier = seen.get(key);
    if (known.has(key) || earlier !== undefined) {
      preview.duplicates++;
      preview.problems.push({
        row: rowNo,
        field: 'Primary mobile',
        problem:
          earlier === undefined
            ? 'Matches an existing patient; not imported'
            : `Same patient as row ${earlier}; not imported`,
      });
      return;
    }
    seen.set(key, rowNo);
    preview.ready.push({
      firstName,
      lastName: get('Last name') || null,
      gender: gender as PatientGender,
      dateOfBirth,
      ageYears: dateOfBirth ? null : Number(ageText),
      primaryMobile: mobile,
      email: email || null,
      bloodGroup: group,
      address: pincode
        ? { line: null, area: null, villageTown: null, district: null, state: null, pincode }
        : null,
    });
  });
  return preview;
}
