import { beforeEach, describe, expect, it } from 'vitest';
import {
  InMemoryNumberSeriesApi,
  NumberSeriesError,
  patternIssues,
  type NewNumberSeries,
} from './number-series';

const gst: NewNumberSeries = {
  code: 'INV-NEW',
  module: 'BIL',
  pattern: 'INV/{FY}/{SEQ:5}',
  scope: 'FACILITY',
  resetRule: 'FINANCIAL_YEAR',
  gapFree: true,
  gstInvoice: true,
};

describe('patternIssues (BR-NUM-04)', () => {
  it('accepts a GST pattern of at most 16 characters with letters, digits, / and -', () => {
    expect(patternIssues('INV/{FY}/{SEQ:5}', true)).toEqual([]);
  });

  it('refuses a GST pattern that can exceed 16 characters', () => {
    expect(patternIssues('INVOICE/{FY}/{SEQ:8}', true)).toContain('too-long');
  });

  it('refuses other characters in a GST pattern', () => {
    expect(patternIssues('INV_{SEQ:5}', true)).toContain('bad-characters');
  });

  it('does not limit non-GST patterns', () => {
    expect(patternIssues('UHID_{FAC}_{SEQ:10}', false)).toEqual([]);
  });

  it('accepts exactly the spec tokens and counts {FY} as four digits (e.g. 2627)', () => {
    expect(patternIssues('{TENANT}-{FAC}-{DEPT}-{YYYY}{YY}{MM}-{SEQ:2}', false)).toEqual([]);
    expect(patternIssues('INVOIC/{FY}/{SEQ:4}', true)).toEqual([]);
    expect(patternIssues('INVOIC/{FY}/{SEQ:5}', true)).toContain('too-long');
    expect(patternIssues('UH{FACILITY}{SEQ:5}', false)).toContain('unknown-token');
    expect(patternIssues('UH{DD}{SEQ:5}', false)).toContain('unknown-token');
  });

  it('counts code tokens at their longest code, so a GST pattern cannot overflow', () => {
    // {FAC} may resolve to a 20-character facility code: over 16 whatever the rest is.
    expect(patternIssues('INV/{FAC}/{FY}/{SEQ:5}', true)).toContain('too-long');
    expect(patternIssues('{DEPT}{SEQ:1}', true)).toContain('too-long');
    expect(patternIssues('{TENANT}{SEQ:1}', true)).toContain('too-long');
    // Non-GST patterns are not length-limited.
    expect(patternIssues('INV/{FAC}/{FY}/{SEQ:5}', false)).toEqual([]);
  });
});

describe('patternIssues: sequence token', () => {
  it('needs exactly one sequence token', () => {
    expect(patternIssues('UH{YYYY}', false)).toContain('no-sequence');
    expect(patternIssues('UH{SEQ:4}{SEQ:4}', false)).toContain('repeated-sequence');
  });

  it('refuses a zero or over-wide sequence', () => {
    expect(patternIssues('UH{SEQ:0}', false)).toContain('invalid-sequence-width');
    expect(patternIssues('UH{SEQ:13}', false)).toContain('invalid-sequence-width');
    expect(patternIssues('UH{SEQ:05}', false)).toContain('invalid-sequence-width');
    expect(patternIssues('UH{SEQ:005}', false)).toContain('invalid-sequence-width');
    expect(patternIssues('UH{SEQ:5}', false)).toEqual([]);
    expect(patternIssues('UH{SEQ:12}', false)).toEqual([]);
  });
});

describe('InMemoryNumberSeriesApi (NUM-S01)', () => {
  let api: InMemoryNumberSeriesApi;

  beforeEach(() => {
    api = new InMemoryNumberSeriesApi();
  });

  it('lists series with the last number issued', async () => {
    const list = await api.list();
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((s) => 'lastIssued' in s)).toBe(true);
  });

  it('reads one series with its last issued number', async () => {
    expect(await api.get('UHID')).toMatchObject({ code: 'UHID', lastIssued: 'UH00000042' });
  });

  it('reports an unknown series code', async () => {
    await expect(api.get('NO-SUCH')).rejects.toEqual(new NumberSeriesError('not-found'));
  });

  it.each(['UH{SEQ:0}', 'UH{SEQ:4}{SEQ:4}'])(
    'refuses invalid sequence %s on create and on edit',
    async (pattern) => {
      await expect(api.create({ ...gst, code: 'NEW', gstInvoice: false, pattern })).rejects.toEqual(
        new NumberSeriesError('invalid-pattern'),
      );
      const unused = await api.create({ ...gst, code: 'EDIT', gstInvoice: false });
      await expect(api.changePattern(unused.code, pattern)).rejects.toEqual(
        new NumberSeriesError('invalid-pattern'),
      );
      expect((await api.get('EDIT')).pattern).toBe(gst.pattern);
    },
  );

  it('creates a series', async () => {
    const created = await api.create(gst);
    expect(created).toMatchObject({ code: 'INV-NEW', lastIssued: null });
  });

  it('BR-NUM-01: refuses a duplicate code and leaves the list unchanged', async () => {
    const [first] = await api.list();
    const before = await api.list();
    await expect(api.create({ ...gst, code: first.code })).rejects.toEqual(
      new NumberSeriesError('duplicate-code'),
    );
    expect(await api.list()).toEqual(before);
  });

  it('BR-NUM-02: refuses an unknown reset rule', async () => {
    await expect(
      api.create({ ...gst, resetRule: 'WEEKLY' as NewNumberSeries['resetRule'] }),
    ).rejects.toEqual(new NumberSeriesError('invalid-reset-rule'));
  });

  it('BR-NUM-04: refuses an invalid GST pattern', async () => {
    await expect(api.create({ ...gst, pattern: 'INVOICE/{FY}/{SEQ:8}' })).rejects.toEqual(
      new NumberSeriesError('invalid-pattern'),
    );
  });

  it('BR-NUM-05: changes a pattern only before its first use in the period', async () => {
    const unused = await api.create(gst);
    const changed = await api.changePattern(unused.code, 'INV-{FY}-{SEQ:5}');
    expect(changed.pattern).toBe('INV-{FY}-{SEQ:5}');
    const used = (await api.list()).find((s) => s.lastIssued !== null)!;
    await expect(api.changePattern(used.code, '{SEQ:6}')).rejects.toEqual(
      new NumberSeriesError('pattern-locked'),
    );
  });
});
