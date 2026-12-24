import type { ImportPreview, PatientImportResult } from '@arkaa/core';
import { type Column, toCsv } from '@arkaa/ui';

/** Steps of the Import patients drawer (DOC-007 12d). */
export const IMPORT_STEPS = ['Template', 'Upload', 'Review', 'Import'] as const;
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

const count = (n: number) => n.toLocaleString('en-IN');
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** A problem with the chosen file before it is read, or null. */
export function checkImportFile(file: { name: string; size: number }): string | null {
  if (!file.name.toLowerCase().endsWith('.csv')) return 'Choose a CSV file made from the template.';
  if (file.size > IMPORT_MAX_BYTES)
    return 'The file is larger than 5 MB; split it and import each part.';
  return null;
}

/** "1,200 rows · 412 KB · for City Care Hospital, Pune". */
export function fileLine(preview: ImportPreview, bytes: number, facility: string): string {
  return `${plural(preview.totalRows, 'row', 'rows')} · ${count(Math.max(1, Math.round(bytes / 1024)))} KB · for ${facility}`;
}

export interface SummaryTile {
  label: string;
  value: string;
  tone: 'default' | 'error';
}

export function summaryTiles(preview: ImportPreview): SummaryTile[] {
  return [
    { label: 'Ready to import', value: count(preview.ready.length), tone: 'default' },
    { label: 'Errors', value: count(preview.errors), tone: 'error' },
    { label: 'Possible duplicates', value: count(preview.duplicates), tone: 'default' },
  ];
}

export const confirmText = (ready: number, facility: string) =>
  `I checked the report and want to import ${plural(ready, 'patient', 'patients')} to ${facility}`;

export const importButtonText = (ready: number) => `Import ${plural(ready, 'patient', 'patients')}`;

export interface ProblemRow {
  id: string;
  row: number;
  field: string;
  problem: string;
}

/** Rows not imported, by row number; a row with several problems keeps the template field order. */
export function problemRows(preview: ImportPreview): ProblemRow[] {
  return preview.problems
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => a.row - b.row || a.i - b.i)
    .map((p, i, all) => ({
      id: `${p.row}-${all.slice(0, i).filter((q) => q.row === p.row).length}`,
      row: p.row,
      field: p.field,
      problem: p.problem,
    }));
}

export const PROBLEM_COLUMNS: Column<ProblemRow>[] = [
  { key: 'row', header: 'Row' },
  { key: 'field', header: 'Field' },
  { key: 'problem', header: 'Problem' },
];

/** The downloadable report: row numbers, fields and problems only. */
export const reportCsv = (preview: ImportPreview) => toCsv(PROBLEM_COLUMNS, problemRows(preview));

export function importResultText(result: PatientImportResult, facility: string): string {
  const done = `${plural(result.imported, 'patient', 'patients')} imported to ${facility}.`;
  if (!result.skipped) return done;
  return `${done} ${plural(result.skipped, 'row', 'rows')} matched a patient registered since the file was checked and were not imported.`;
}

/** Title of the notice above the report (DOC-007 12d). */
export function readyNotice(ready: number): string {
  if (ready === 0) return 'No rows are ready to import';
  if (ready === 1) return 'Only the 1 ready row is imported';
  return `Only the ${count(ready)} ready rows are imported`;
}
