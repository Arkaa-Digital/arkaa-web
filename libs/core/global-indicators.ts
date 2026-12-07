import { Injectable } from '@angular/core';

/** MDM: Global Indicators are the shared dropdown lists (BR-MDM-01). */
export interface IndicatorValue {
  /** Immutable once saved. */
  code: string;
  display: string;
  sortOrder: number;
  activeFrom: string;
  active: boolean;
  /** Optional standard code, e.g. a FHIR or ABDM code. */
  mapping: string | null;
  /** System values can be relabelled but not deactivated or removed. */
  locked: boolean;
}

export interface IndicatorSummary {
  code: string;
  name: string;
  module: string;
  locked: boolean;
}

export interface IndicatorDetail extends IndicatorSummary {
  values: IndicatorValue[];
}

export interface NewIndicatorValue {
  code: string;
  display: string;
  activeFrom: string;
  mapping: string | null;
  /** 1-based position in the list; omitted means after the last value. */
  sortOrder?: number;
}

export type GlobalIndicatorErrorCode =
  | 'not-found'
  | 'duplicate-code'
  | 'locked-value'
  | 'invalid-order'
  | 'empty-display'
  | 'empty-code'
  | 'invalid-position';

export class GlobalIndicatorError extends Error {
  constructor(readonly code: GlobalIndicatorErrorCode) {
    super(code);
  }
}

const ERROR_TEXT: Record<GlobalIndicatorErrorCode, string> = {
  'not-found': 'This indicator or value no longer exists',
  'duplicate-code': 'This code is already used in this indicator',
  'locked-value': 'System values can be relabelled but not deactivated',
  'invalid-order': 'The order no longer matches the values; reload and try again',
  'empty-display': 'Enter a display text',
  'empty-code': 'Enter a code',
  'invalid-position': 'Enter a sort order from 1 to one more than the number of values',
};

/** User-facing text for an adapter error (unknown errors get a generic message). */
export function indicatorErrorText(error: unknown): string {
  return error instanceof GlobalIndicatorError
    ? ERROR_TEXT[error.code]
    : 'Something went wrong; try again';
}

/** Moves one code up (-1) or down (+1); unchanged at either end. */
export function moveCode(codes: readonly string[], code: string, step: -1 | 1): string[] {
  const order = [...codes];
  const from = order.indexOf(code);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const moved = order[from] as string;
  order[from] = order[to] as string;
  order[to] = moved;
  return order;
}

/** Port for MDM-S01/S02; WEB-006 provides the HTTP adapter from CORE-032. */
export abstract class GlobalIndicatorApi {
  abstract listByModule(
    search?: string,
  ): Promise<{ module: string; indicators: IndicatorSummary[] }[]>;
  abstract get(indicator: string): Promise<IndicatorDetail>;
  abstract addValue(indicator: string, value: NewIndicatorValue): Promise<IndicatorDetail>;
  abstract relabel(indicator: string, code: string, display: string): Promise<IndicatorDetail>;
  abstract reorder(indicator: string, codes: string[]): Promise<IndicatorDetail>;
  abstract deactivate(indicator: string, code: string): Promise<IndicatorDetail>;
}

const value = (
  code: string,
  display: string,
  sortOrder: number,
  locked = false,
): IndicatorValue => ({
  code,
  display,
  sortOrder,
  activeFrom: '2026-01-01',
  active: true,
  mapping: null,
  locked,
});

/** Synthetic data only. */
function seed(): IndicatorDetail[] {
  return [
    {
      code: 'GI:TITLE',
      name: 'Title',
      module: 'PAT',
      locked: false,
      values: [value('MR', 'Mr', 1), value('MS', 'Ms', 2), value('MRS', 'Mrs', 3)],
    },
    {
      code: 'GI:GENDER',
      name: 'Gender',
      module: 'PAT',
      locked: true,
      values: [
        value('M', 'Male', 1, true),
        value('F', 'Female', 2, true),
        value('O', 'Other', 3, true),
      ],
    },
    {
      code: 'GI:PAYMENT_MODE',
      name: 'Payment mode',
      module: 'BIL',
      locked: false,
      values: [value('CASH', 'Cash', 1), value('UPI', 'UPI', 2), value('CARD', 'Card', 3)],
    },
  ];
}

@Injectable()
export class InMemoryGlobalIndicatorApi extends GlobalIndicatorApi {
  private readonly indicators = seed();

  async listByModule(search = '') {
    const term = search.trim().toLowerCase();
    const groups = new Map<string, IndicatorSummary[]>();
    for (const { code, name, module, locked } of this.indicators) {
      const summary: IndicatorSummary = { code, name, module, locked };
      if (
        term &&
        !summary.name.toLowerCase().includes(term) &&
        !summary.code.toLowerCase().includes(term)
      )
        continue;
      groups.set(summary.module, [...(groups.get(summary.module) ?? []), summary]);
    }
    return [...groups].map(([module, indicators]) => ({ module, indicators }));
  }

  async get(indicator: string) {
    return structuredClone(this.find(indicator));
  }

  async addValue(indicator: string, input: NewIndicatorValue) {
    const target = this.find(indicator);
    const code = input.code.trim().toUpperCase();
    if (!code) throw new GlobalIndicatorError('empty-code');
    if (!input.display.trim()) throw new GlobalIndicatorError('empty-display');
    if (target.values.some((v) => v.code === code))
      throw new GlobalIndicatorError('duplicate-code');
    const position = input.sortOrder ?? target.values.length + 1;
    if (!Number.isInteger(position) || position < 1 || position > target.values.length + 1)
      throw new GlobalIndicatorError('invalid-position');
    target.values.splice(position - 1, 0, {
      display: input.display,
      activeFrom: input.activeFrom,
      mapping: input.mapping,
      code,
      sortOrder: position,
      active: true,
      locked: false,
    });
    target.values.forEach((v, i) => (v.sortOrder = i + 1));
    return this.get(indicator);
  }

  async relabel(indicator: string, code: string, display: string) {
    if (!display.trim()) throw new GlobalIndicatorError('empty-display');
    this.value(indicator, code).display = display.trim();
    return this.get(indicator);
  }

  async reorder(indicator: string, codes: string[]) {
    const target = this.find(indicator);
    const current = target.values.map((v) => v.code);
    if (codes.length !== current.length || !current.every((c) => codes.includes(c))) {
      throw new GlobalIndicatorError('invalid-order');
    }
    for (const v of target.values) v.sortOrder = codes.indexOf(v.code) + 1;
    target.values.sort((a, b) => a.sortOrder - b.sortOrder);
    return this.get(indicator);
  }

  async deactivate(indicator: string, code: string) {
    const target = this.value(indicator, code);
    if (target.locked) throw new GlobalIndicatorError('locked-value');
    target.active = false;
    return this.get(indicator);
  }

  private find(indicator: string) {
    const found = this.indicators.find((i) => i.code === indicator);
    if (!found) throw new GlobalIndicatorError('not-found');
    return found;
  }

  private value(indicator: string, code: string) {
    const found = this.find(indicator).values.find((v) => v.code === code);
    if (!found) throw new GlobalIndicatorError('not-found');
    return found;
  }
}
