import { describe, expect, it } from 'vitest';
import type { PatientSummary } from './patient-directory';
import {
  IMPORT_TEMPLATE_HEADERS,
  PatientImportFileError,
  importTemplateCsv,
  parseCsv,
  previewImport,
} from './patient-import';

const now = new Date(2026, 11, 23, 10, 0);
const HEADER = IMPORT_TEMPLATE_HEADERS.join(',');

const existing = (over: Partial<PatientSummary> = {}): PatientSummary => ({
  id: 'p-100322',
  uhid: '100322',
  firstName: 'Imran',
  lastName: 'Shaikh',
  email: null,
  dateOfBirth: null,
  ageYears: 58,
  gender: 'MALE',
  primaryMobile: '9900000043',
  bloodGroup: null,
  registeredAt: now.toISOString(),
  active: true,
  restricted: false,
  allergy: false,
  emergency: false,
  ...over,
});

const file = (...rows: string[]) => [HEADER, ...rows].join('\r\n');
// First name, Last name, Gender, Date of birth, Age, Primary mobile, Email, Blood group, Pincode
const ok = 'Kavya,Rao,Female,10/05/1994,,9876543210,kavya@mail.example,O+,411001';

describe('parseCsv', () => {
  it('reads quoted cells, doubled quotes, embedded commas and line breaks', () => {
    expect(parseCsv('a,"b, c","d ""e"""\r\n"f\ng",h\n')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['f\ng', 'h'],
    ]);
  });

  it('drops a byte order mark and blank lines', () => {
    expect(parseCsv('\uFEFFa,b\n\n,,\n c ,d\n')).toEqual([
      ['a', 'b'],
      [' c ', 'd'],
    ]);
  });

  it('keeps a quote inside an unquoted cell and refuses an unclosed quoted cell', () => {
    expect(parseCsv('a 5" tall,b')).toEqual([['a 5" tall', 'b']]);
    expect(() => parseCsv('a,"b\nc,d')).toThrow(PatientImportFileError);
  });
});

describe('importTemplateCsv', () => {
  it('is the header row only, with no patient data', () => {
    expect(importTemplateCsv()).toBe(`${HEADER}\r\n`);
  });
});

describe('previewImport (PAT-S07, design 12d)', () => {
  it('maps a valid row to a registration for the selected facility', () => {
    const preview = previewImport(file(ok), 'legacy.csv', [], now);
    expect(preview).toMatchObject({ fileName: 'legacy.csv', totalRows: 1, errors: 0 });
    expect(preview.ready).toEqual([
      {
        firstName: 'Kavya',
        lastName: 'Rao',
        gender: 'FEMALE',
        dateOfBirth: '1994-05-10',
        ageYears: null,
        primaryMobile: '9876543210',
        email: 'kavya@mail.example',
        bloodGroup: 'O_POS',
        address: {
          line: null,
          area: null,
          villageTown: null,
          district: null,
          state: null,
          pincode: '411001',
        },
      },
    ]);
  });

  it('reports each problem by spreadsheet row and field, in words', () => {
    const preview = previewImport(
      file(
        'Asha,Kale,Female,,40,987654321,,,',
        'Nilesh,More,,,33,9876500001,,,',
        'Ritu,Jain,Female,31/02/1979,,9876500002,,,',
        'Om,Patil,Male,,25,9876500003,,,4110',
        ',Shah,Male,,25,9876500004,,,',
        'Tara,Shah,Female,,,9876500005,not-an-email,Z+,',
        'Dev,Shah,Unknown,01/01/2999,,5876500006,,,',
      ),
      'f.csv',
      [],
      now,
    );
    expect(preview.ready).toEqual([]);
    expect(preview.errors).toBe(7);
    expect(preview.problems).toEqual([
      { row: 2, field: 'Primary mobile', problem: '9 digits; must be 10 digits' },
      { row: 3, field: 'Gender', problem: 'Missing; choose Male, Female or Other' },
      { row: 4, field: 'Date of birth', problem: '31/02/1979 is not a date' },
      { row: 5, field: 'Pincode', problem: '4110 must be 6 digits' },
      { row: 6, field: 'First name', problem: 'Missing' },
      { row: 7, field: 'Date of birth', problem: 'Missing; enter the date of birth or the age' },
      { row: 7, field: 'Email', problem: 'not-an-email is not an email address' },
      { row: 7, field: 'Blood group', problem: 'Z+ is not a blood group' },
      { row: 8, field: 'Gender', problem: 'Unknown is not Male, Female or Other' },
      { row: 8, field: 'Date of birth', problem: '01/01/2999 is in the future' },
      { row: 8, field: 'Primary mobile', problem: 'Must start with 6, 7, 8 or 9' },
    ]);
  });

  it('reports spreadsheet row numbers after blank rows', () => {
    const text = [HEADER, ok, ',,,,,,,,', '', 'Om,Patil,Male,,25,987650000,,,'].join('\n');
    expect(previewImport(text, 'f.csv', [], now).problems).toEqual([
      { row: 5, field: 'Primary mobile', problem: '9 digits; must be 10 digits' },
    ]);
  });

  it('accepts the age instead of the date of birth, and short gender and blood group forms', () => {
    const preview = previewImport(file('Mohan,,m,,61,98765 43210,,AB negative,'), 'f.csv', [], now);
    expect(preview.ready[0]).toMatchObject({
      firstName: 'Mohan',
      lastName: null,
      gender: 'MALE',
      ageYears: 61,
      dateOfBirth: null,
      primaryMobile: '9876543210',
      bloodGroup: 'AB_NEG',
      address: null,
    });
  });

  it('rejects an age outside 0 to 130', () => {
    const preview = previewImport(file('Old,One,Male,,131,9876543210,,,'), 'f.csv', [], now);
    expect(preview.problems).toEqual([
      { row: 2, field: 'Age', problem: '131 must be a whole number of years from 0 to 130' },
    ]);
  });

  it('leaves out rows that match an existing patient, without showing the record', () => {
    const preview = previewImport(
      file('imran,Khan,Male,,30,9900000043,,,', ok),
      'f.csv',
      [existing()],
      now,
    );
    expect(preview.duplicates).toBe(1);
    expect(preview.ready).toHaveLength(1);
    expect(preview.problems).toEqual([
      { row: 2, field: 'Primary mobile', problem: 'Matches an existing patient; not imported' },
    ]);
    expect(JSON.stringify(preview.problems)).not.toContain('100322');
  });

  it('also checks restricted records, with the same words, so they are never imported twice', () => {
    const preview = previewImport(
      file('Imran,Khan,Male,,30,9900000043,,,'),
      'f.csv',
      [existing({ restricted: true })],
      now,
    );
    expect(preview.ready).toEqual([]);
    expect(preview.problems[0]?.problem).toBe('Matches an existing patient; not imported');
  });

  it('leaves out a repeated patient within the same file', () => {
    const preview = previewImport(file(ok, ok), 'f.csv', [], now);
    expect(preview.ready).toHaveLength(1);
    expect(preview.duplicates).toBe(1);
    expect(preview.problems).toEqual([
      { row: 3, field: 'Primary mobile', problem: 'Same patient as row 2; not imported' },
    ]);
  });

  it('never reads identity number columns from the file', () => {
    const text = [`${HEADER},Aadhaar,PAN,Passport,ABHA`, `${ok},123412341234,ABCDE1234F,X1,9`].join(
      '\n',
    );
    const preview = previewImport(text, 'f.csv', [], now);
    expect(preview.ignoredColumns).toEqual(['Aadhaar', 'PAN', 'Passport', 'ABHA']);
    expect(JSON.stringify(preview.ready)).not.toMatch(/1234|ABCDE|X1/);
  });

  it('matches template headers whatever their case and spacing', () => {
    const text = ['  first NAME ,GENDER,Primary Mobile,AGE', 'Kavya,F,9876543210,30'].join('\n');
    expect(previewImport(text, 'f.csv', [], now).ready).toHaveLength(1);
  });

  it('refuses a file that is empty, misses a required column or is too large', () => {
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e instanceof PatientImportFileError ? e.message : 'other';
      }
      return 'none';
    };
    expect(code(() => previewImport('', 'f.csv', [], now))).toBe('The file has no rows to import.');
    expect(code(() => previewImport(HEADER, 'f.csv', [], now))).toBe(
      'The file has no rows to import.',
    );
    expect(code(() => previewImport('First name,Gender\nA,Male', 'f.csv', [], now))).toBe(
      'The file does not match the template: the Primary mobile column is missing.',
    );
    const big = file(...Array.from({ length: 5001 }, () => ok));
    expect(code(() => previewImport(big, 'f.csv', [], now))).toBe(
      'The file has more than 5,000 rows; split it and import each part.',
    );
  });
});
