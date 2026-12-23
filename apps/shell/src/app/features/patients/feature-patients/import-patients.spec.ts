import { describe, expect, it } from 'vitest';
import type { ImportPreview } from '@arkaa/core';
import {
  IMPORT_STEPS,
  checkImportFile,
  confirmText,
  fileLine,
  importButtonText,
  importResultText,
  problemRows,
  readyNotice,
  reportCsv,
  summaryTiles,
} from './import-patients';

const preview = (over: Partial<ImportPreview> = {}): ImportPreview => ({
  fileName: 'legacy-patients-dec.csv',
  totalRows: 1200,
  ready: Array.from({ length: 1180 }, () => ({
    firstName: 'A',
    lastName: null,
    gender: 'MALE' as const,
    dateOfBirth: null,
    ageYears: 30,
    primaryMobile: '9876543210',
    email: null,
    bloodGroup: null,
  })),
  errors: 14,
  duplicates: 6,
  problems: [
    { row: 52, field: 'Date of birth', problem: '31/02/1979 is not a date' },
    { row: 14, field: 'Primary mobile', problem: '9 digits; must be 10 digits' },
  ],
  ignoredColumns: [],
  ...over,
});

describe('patient import view (PAT-S07, design 12d)', () => {
  it('has the four steps of the design', () => {
    expect(IMPORT_STEPS).toEqual(['Template', 'Upload', 'Review', 'Import']);
  });

  it('accepts CSV files up to 5 MB only', () => {
    expect(checkImportFile({ name: 'a.csv', size: 1000 })).toBeNull();
    expect(checkImportFile({ name: 'A.CSV', size: 5 * 1024 * 1024 })).toBeNull();
    expect(checkImportFile({ name: 'a.xlsx', size: 10 })).toBe(
      'Choose a CSV file made from the template.',
    );
    expect(checkImportFile({ name: 'a.csv', size: 5 * 1024 * 1024 + 1 })).toBe(
      'The file is larger than 5 MB; split it and import each part.',
    );
  });

  it('describes the file, the counts and the confirmation in words', () => {
    expect(fileLine(preview(), 412 * 1024, 'City Care Hospital, Pune')).toBe(
      '1,200 rows · 412 KB · for City Care Hospital, Pune',
    );
    expect(fileLine(preview({ totalRows: 1 }), 100, 'Main Hospital')).toBe(
      '1 row · 1 KB · for Main Hospital',
    );
    expect(summaryTiles(preview())).toEqual([
      { label: 'Ready to import', value: '1,180', tone: 'default' },
      { label: 'Errors', value: '14', tone: 'error' },
      { label: 'Possible duplicates', value: '6', tone: 'default' },
    ]);
    expect(confirmText(1180, 'City Care Hospital, Pune')).toBe(
      'I checked the report and want to import 1,180 patients to City Care Hospital, Pune',
    );
    expect(importButtonText(1180)).toBe('Import 1,180 patients');
    expect(importButtonText(1)).toBe('Import 1 patient');
  });

  it('says how many ready rows are imported', () => {
    expect(readyNotice(0)).toBe('No rows are ready to import');
    expect(readyNotice(1)).toBe('Only the 1 ready row is imported');
    expect(readyNotice(1180)).toBe('Only the 1,180 ready rows are imported');
  });

  it('lists problems by row, then field order of the file', () => {
    expect(problemRows(preview()).map((r) => r.row)).toEqual([14, 52]);
    expect(problemRows(preview())[0]).toEqual({
      id: '14-0',
      row: 14,
      field: 'Primary mobile',
      problem: '9 digits; must be 10 digits',
    });
  });

  it('downloads the report with row, field and problem only', () => {
    expect(reportCsv(preview())).toBe(
      'Row,Field,Problem\r\n14,Primary mobile,9 digits; must be 10 digits\r\n52,Date of birth,31/02/1979 is not a date\r\n',
    );
  });

  it('neutralises spreadsheet formulas from the file in the report', () => {
    const csv = reportCsv(
      preview({
        problems: [{ row: 3, field: 'Email', problem: '=HYPERLINK("x") is not an email address' }],
      }),
    );
    expect(csv).toContain(`"'=HYPERLINK(""x"") is not an email address"`);
  });

  it('states the result, including rows skipped as duplicates at import time', () => {
    expect(importResultText({ imported: 1180, skipped: 0 }, 'Main Hospital')).toBe(
      '1,180 patients imported to Main Hospital.',
    );
    expect(importResultText({ imported: 1, skipped: 2 }, 'Main Hospital')).toBe(
      '1 patient imported to Main Hospital. 2 rows matched a patient registered since the file was checked and were not imported.',
    );
  });
});
