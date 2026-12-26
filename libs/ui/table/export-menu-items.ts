import type { MenuItem } from '../primitives/menu';
import type { ExportFormat, ExportScope } from './export-audit';

const COUNT = new Intl.NumberFormat('en-IN');
const FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'CSV', label: 'CSV' },
  { format: 'XLSX', label: 'Excel (.xlsx)' },
];

/**
 * The Export menu (standard 04 §7): Current page, Selected rows (when any) and All matching rows
 * (when the list can page them and the count is known), each as CSV or Excel.
 */
export function exportMenuItems(options: {
  pageRows: number;
  selectedRows: number;
  matching: number | null;
}): MenuItem[] {
  const scopes: { scope: ExportScope; label: string }[] = [];
  if (options.pageRows > 0) scopes.push({ scope: 'PAGE', label: 'Current page' });
  if (options.selectedRows > 0) {
    scopes.push({
      scope: 'SELECTED',
      label: `Selected rows (${COUNT.format(options.selectedRows)})`,
    });
  }
  if (options.matching !== null && options.matching > 0) {
    scopes.push({
      scope: 'ALL_MATCHING',
      label: `All matching rows (${COUNT.format(options.matching)})`,
    });
  }
  return scopes.flatMap(({ scope, label }) =>
    FORMATS.map(({ format, label: as }) => ({
      id: `${scope}:${format}`,
      label: `${label} as ${as}`,
    })),
  );
}

/** The scope and format of a chosen menu item, or null for an unknown id. */
export function exportChoice(id: string): { scope: ExportScope; format: ExportFormat } | null {
  const [scope, format] = id.split(':');
  const scopes: ExportScope[] = ['PAGE', 'SELECTED', 'ALL_MATCHING'];
  const formats: ExportFormat[] = ['CSV', 'XLSX'];
  if (!scopes.includes(scope as ExportScope) || !formats.includes(format as ExportFormat))
    return null;
  return { scope: scope as ExportScope, format: format as ExportFormat };
}

/** "500 of 1,234 rows" while paging. */
export function exportProgress(fetched: number, expected: number): string {
  return `${COUNT.format(fetched)} of ${COUNT.format(expected)} rows`;
}

/** Share of the rows fetched, 0 to 100. */
export function exportPercent(fetched: number, expected: number): number {
  if (expected <= 0) return 0;
  return Math.min(100, Math.round((fetched / expected) * 100));
}

/** "Exported 1,234 rows" / "Exported 1 row". */
export function exportedText(rows: number): string {
  return `Exported ${COUNT.format(rows)} ${rows === 1 ? 'row' : 'rows'}`;
}
