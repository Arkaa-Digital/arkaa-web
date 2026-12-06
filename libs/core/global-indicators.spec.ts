import { beforeEach, describe, expect, it } from 'vitest';
import {
  GlobalIndicatorError,
  indicatorErrorText,
  InMemoryGlobalIndicatorApi,
  moveCode,
} from './global-indicators';

describe('InMemoryGlobalIndicatorApi (MDM-S01/S02, BR-MDM-01)', () => {
  let api: InMemoryGlobalIndicatorApi;

  beforeEach(() => {
    api = new InMemoryGlobalIndicatorApi();
  });

  it('lists indicators grouped by module and marks system-locked ones', async () => {
    const groups = await api.listByModule();
    const patient = groups.find((group) => group.module === 'PAT');
    expect(patient?.indicators.map((i) => i.code)).toContain('GI:TITLE');
    const gender = groups.flatMap((g) => g.indicators).find((i) => i.code === 'GI:GENDER');
    expect(gender?.locked).toBe(true);
  });

  it('filters the list by name', async () => {
    const groups = await api.listByModule('pay');
    expect(groups.flatMap((g) => g.indicators).map((i) => i.code)).toEqual(['GI:PAYMENT_MODE']);
  });

  it('adds a value at the end of the sort order', async () => {
    const detail = await api.addValue('GI:TITLE', {
      code: 'DR',
      display: 'Dr',
      activeFrom: '2026-12-01',
      mapping: null,
    });
    expect(detail.values.at(-1)).toMatchObject({ code: 'DR', display: 'Dr', active: true });
    expect(detail.values.map((v) => v.sortOrder)).toEqual(
      [...detail.values.map((v) => v.sortOrder)].sort((a, b) => a - b),
    );
  });

  it('adds a value at a chosen position and renumbers the rest', async () => {
    const before = (await api.get('GI:TITLE')).values.map((v) => v.code);
    const detail = await api.addValue('GI:TITLE', {
      code: 'DR',
      display: 'Dr',
      activeFrom: '2026-12-01',
      mapping: null,
      sortOrder: 2,
    });
    expect(detail.values.map((v) => v.code)).toEqual([before[0], 'DR', ...before.slice(1)]);
    expect(detail.values.map((v) => v.sortOrder)).toEqual(detail.values.map((_, i) => i + 1));
  });

  it.each([0, 99, 1.5])('rejects sort order %j and leaves the values unchanged', async (order) => {
    const before = await api.get('GI:TITLE');
    await expect(
      api.addValue('GI:TITLE', {
        code: 'DR',
        display: 'Dr',
        activeFrom: '2026-12-01',
        mapping: null,
        sortOrder: order,
      }),
    ).rejects.toEqual(new GlobalIndicatorError('invalid-position'));
    expect(await api.get('GI:TITLE')).toEqual(before);
  });

  it('rejects a whitespace-only code', async () => {
    const before = await api.get('GI:TITLE');
    await expect(
      api.addValue('GI:TITLE', {
        code: '   ',
        display: 'Blank',
        activeFrom: '2026-12-01',
        mapping: null,
      }),
    ).rejects.toEqual(new GlobalIndicatorError('empty-code'));
    expect(await api.get('GI:TITLE')).toEqual(before);
  });

  it('rejects a duplicate code in the same indicator', async () => {
    await expect(
      api.addValue('GI:TITLE', {
        code: 'MR',
        display: 'Mister',
        activeFrom: '2026-12-01',
        mapping: null,
      }),
    ).rejects.toEqual(new GlobalIndicatorError('duplicate-code'));
  });

  it('relabels a locked value but refuses to deactivate it', async () => {
    const detail = await api.relabel('GI:GENDER', 'F', 'Woman');
    expect(detail.values.find((v) => v.code === 'F')?.display).toBe('Woman');
    await expect(api.deactivate('GI:GENDER', 'F')).rejects.toEqual(
      new GlobalIndicatorError('locked-value'),
    );
  });

  it('deactivates an ordinary value and keeps its code', async () => {
    const detail = await api.deactivate('GI:TITLE', 'MS');
    expect(detail.values.find((v) => v.code === 'MS')).toMatchObject({ active: false });
  });

  it('reorders values by the given codes', async () => {
    const before = await api.get('GI:TITLE');
    const codes = before.values.map((v) => v.code).reverse();
    const after = await api.reorder('GI:TITLE', codes);
    expect(after.values.map((v) => v.code)).toEqual(codes);
  });

  it('refuses a reorder that drops or adds codes', async () => {
    await expect(api.reorder('GI:TITLE', ['MR'])).rejects.toEqual(
      new GlobalIndicatorError('invalid-order'),
    );
  });

  it('reports an unknown indicator', async () => {
    await expect(api.get('GI:NOPE')).rejects.toEqual(new GlobalIndicatorError('not-found'));
  });

  it('refuses an empty display text when adding or relabelling', async () => {
    const empty = new GlobalIndicatorError('empty-display');
    await expect(
      api.addValue('GI:TITLE', {
        code: 'DR',
        display: ' ',
        activeFrom: '2026-12-01',
        mapping: null,
      }),
    ).rejects.toEqual(empty);
    await expect(api.relabel('GI:TITLE', 'MR', '')).rejects.toEqual(empty);
  });
});

describe('Global Indicator screen helpers', () => {
  it('moves a code up or down and leaves the ends unchanged', () => {
    expect(moveCode(['A', 'B', 'C'], 'B', -1)).toEqual(['B', 'A', 'C']);
    expect(moveCode(['A', 'B', 'C'], 'B', 1)).toEqual(['A', 'C', 'B']);
    expect(moveCode(['A', 'B', 'C'], 'A', -1)).toEqual(['A', 'B', 'C']);
    expect(moveCode(['A', 'B', 'C'], 'C', 1)).toEqual(['A', 'B', 'C']);
  });

  it('turns adapter errors into readable text', () => {
    expect(indicatorErrorText(new GlobalIndicatorError('duplicate-code'))).toBe(
      'This code is already used in this indicator',
    );
    expect(indicatorErrorText(new GlobalIndicatorError('locked-value'))).toContain('System values');
    expect(indicatorErrorText(new Error('boom'))).toBe('Something went wrong; try again');
  });
});
