import { strToU8, zipSync } from 'fflate';
import type { StatusTone } from '../primitives/variants';

export interface Column<T> {
  key: keyof T & string;
  header: string;
  numeric?: boolean;
  /** Show the value as a status chip; returns the tone for the value. */
  tone?: (value: T[keyof T & string]) => StatusTone;
  /** A secondary line shown under the value in muted text, such as an email under a name. */
  sub?: keyof T & string;
  /** Sort by this field instead of the shown text, such as an ISO date behind "19 Dec 2026". */
  sortKey?: keyof T & string;
  /**
   * Show the value (true or false) as a switch named by `label`. The switch only asks: it shows
   * the row's value until the rows are reloaded with the change (DOC-007 09b provider list).
   */
  toggle?: { label: (row: T) => string; disabled?: (row: T) => boolean };
  /** Display text for the value, such as an amount with two decimals; exports keep the value. */
  display?: (value: T[keyof T & string]) => string;
}

const cell = (value: unknown) => (value === null || value === undefined ? '' : String(value));

/** RFC 4180 CSV. Text starting with = + - @ is prefixed with ' so spreadsheets do not run it. */
export function toCsv<T>(columns: Column<T>[], rows: T[]): string {
  const field = (value: string, numeric = false) => {
    const safe = !numeric && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const lines = [columns.map((c) => field(c.header))];
  for (const row of rows) lines.push(columns.map((c) => field(cell(row[c.key]), c.numeric)));
  return lines.map((line) => line.join(',') + '\r\n').join('');
}

const xml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

const columnName = (index: number) => {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
};

/** Minimal single-sheet XLSX. Text is stored as inline strings, so formulas are never created. */
export function toXlsx<T>(columns: Column<T>[], rows: T[]): Uint8Array {
  const text = (ref: string, value: string) =>
    `<c r="${ref}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`;
  const sheetRows = [
    columns.map((c, i) => text(`${columnName(i)}1`, c.header)),
    ...rows.map((row, r) =>
      columns.map((c, i) => {
        const ref = `${columnName(i)}${r + 2}`;
        const value = row[c.key];
        return c.numeric && typeof value === 'number' && Number.isFinite(value)
          ? `<c r="${ref}"><v>${value}</v></c>`
          : text(ref, cell(value));
      }),
    ),
  ].map((cells, r) => `<row r="${r + 1}">${cells.join('')}</row>`);
  const ns = 'http://schemas.openxmlformats.org';
  return zipSync({
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="Export" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}/spreadsheetml/2006/main"><sheetData>${sheetRows.join('')}</sheetData></worksheet>`,
    ),
  });
}

/** Saves bytes or text as a download in the browser. */
export function download(name: string, data: Uint8Array | string, type: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}
