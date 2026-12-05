import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toCsv, toXlsx, type Column } from './export';

interface Row {
  name: string;
  uhid: string;
  amount: number;
}
const columns: Column<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'uhid', header: 'UHID' },
  { key: 'amount', header: 'Amount', numeric: true },
];
const rows: Row[] = [
  { name: 'Asha, "A"', uhid: 'U-1', amount: 1200.5 },
  { name: '=HYPERLINK("x")', uhid: '+91', amount: 0 },
];

describe('toCsv', () => {
  it('quotes fields and escapes quotes, with CRLF line ends', () => {
    expect(toCsv(columns, rows.slice(0, 1))).toBe(
      'Name,UHID,Amount\r\n"Asha, ""A""",U-1,1200.5\r\n',
    );
  });

  it('neutralises spreadsheet formulas in text cells', () => {
    expect(toCsv(columns, rows.slice(1))).toContain(`"'=HYPERLINK(""x"")",'+91,0`);
  });
});

describe('toXlsx', () => {
  it('writes a workbook with inline text and numeric cells', () => {
    const files = unzipSync(toXlsx(columns, rows));
    expect(Object.keys(files)).toContain('xl/worksheets/sheet1.xml');
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(sheet).toContain('<c r="A2" t="inlineStr"><is><t>Asha, &quot;A&quot;</t></is></c>');
    expect(sheet).toContain('<c r="C2"><v>1200.5</v></c>');
    expect(sheet).toContain('<t>=HYPERLINK(&quot;x&quot;)</t>');
  });
});
