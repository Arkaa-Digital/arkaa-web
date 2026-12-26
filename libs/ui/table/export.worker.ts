/// <reference lib="webworker" />
import { type Column, toCsv, toXlsx } from './export';

/** What the export worker receives: plain columns and rows only (`ExportBuildMessage`). */
interface BuildMessage {
  format: 'CSV' | 'XLSX';
  columns: Column<Record<string, string | number>>[];
  rows: Record<string, string | number>[];
}

/**
 * Builds an export file off the page's thread, so a 50,000-row file never freezes the screen.
 * It imports only the file writers, nothing of Angular.
 */
addEventListener('message', ({ data }: MessageEvent<BuildMessage>) => {
  try {
    const file =
      data.format === 'CSV' ? toCsv(data.columns, data.rows) : toXlsx(data.columns, data.rows);
    postMessage({ file }, typeof file === 'string' ? [] : [file.buffer]);
  } catch {
    postMessage({ error: true });
  }
});
