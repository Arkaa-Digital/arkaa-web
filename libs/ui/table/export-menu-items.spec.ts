import { describe, expect, it } from 'vitest';
import {
  exportChoice,
  exportMenuItems,
  exportPercent,
  exportProgress,
  exportedText,
} from './export-menu-items';

describe('export menu items', () => {
  it('offers current page, selected rows and all matching rows, each as CSV or Excel', () => {
    expect(exportMenuItems({ pageRows: 50, selectedRows: 3, matching: 1234 })).toEqual([
      { id: 'PAGE:CSV', label: 'Current page as CSV' },
      { id: 'PAGE:XLSX', label: 'Current page as Excel (.xlsx)' },
      { id: 'SELECTED:CSV', label: 'Selected rows (3) as CSV' },
      { id: 'SELECTED:XLSX', label: 'Selected rows (3) as Excel (.xlsx)' },
      { id: 'ALL_MATCHING:CSV', label: 'All matching rows (1,234) as CSV' },
      { id: 'ALL_MATCHING:XLSX', label: 'All matching rows (1,234) as Excel (.xlsx)' },
    ]);
  });

  it('leaves out selected rows without a selection and all matching without a count', () => {
    const ids = exportMenuItems({ pageRows: 50, selectedRows: 0, matching: null }).map((i) => i.id);
    expect(ids).toEqual(['PAGE:CSV', 'PAGE:XLSX']);
    expect(exportMenuItems({ pageRows: 0, selectedRows: 0, matching: 0 })).toEqual([]);
    expect(exportMenuItems({ pageRows: 0, selectedRows: 0, matching: 123456 })[0]?.label).toBe(
      'All matching rows (1,23,456) as CSV',
    );
  });

  it('reads a chosen item back', () => {
    expect(exportChoice('ALL_MATCHING:XLSX')).toEqual({ scope: 'ALL_MATCHING', format: 'XLSX' });
    expect(exportChoice('PAGE:PDF')).toBeNull();
    expect(exportChoice('ROWS:CSV')).toBeNull();
  });

  it('words progress and the result', () => {
    expect(exportProgress(500, 1234)).toBe('500 of 1,234 rows');
    expect(exportPercent(500, 1234)).toBe(41);
    expect(exportPercent(1300, 1234)).toBe(100);
    expect(exportPercent(0, 0)).toBe(0);
    expect(exportedText(1)).toBe('Exported 1 row');
    expect(exportedText(1234)).toBe('Exported 1,234 rows');
  });
});
