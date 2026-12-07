import { Injectable } from '@angular/core';

/** NUM-S01 number series (spec 1, section NUM). Allocation stays in the service (CORE-011). */
export type ResetRule = 'NEVER' | 'YEARLY' | 'FINANCIAL_YEAR' | 'MONTHLY' | 'DAILY';
export const RESET_RULES: readonly ResetRule[] = [
  'NEVER',
  'YEARLY',
  'FINANCIAL_YEAR',
  'MONTHLY',
  'DAILY',
];

export interface NewNumberSeries {
  code: string;
  /** Owning module (BR-NUM-01). */
  module: string;
  /** Literal text plus tokens {TENANT}, {FAC}, {DEPT}, {YYYY}, {YY}, {FY}, {MM}, {SEQ:n}. */
  pattern: string;
  scope: 'TENANT' | 'FACILITY';
  resetRule: ResetRule;
  /** Display only: gap-free numbers are allocated at finalisation by the service. */
  gapFree: boolean;
  /** GST invoice numbers follow BR-NUM-04. */
  gstInvoice: boolean;
}

export interface NumberSeries extends NewNumberSeries {
  /** Last number issued in the current period, or null before first use. */
  lastIssued: string | null;
}

export type NumberSeriesErrorCode =
  'not-found' | 'duplicate-code' | 'invalid-reset-rule' | 'invalid-pattern' | 'pattern-locked';

export class NumberSeriesError extends Error {
  constructor(readonly code: NumberSeriesErrorCode) {
    super(code);
  }
}

/** Spec 1, NUM pattern tokens. {FY} is four digits (e.g. 2627). */
const TOKEN_WIDTH: Record<string, number> = { YYYY: 4, YY: 2, FY: 4, MM: 2 };
/** A pattern has exactly one {SEQ:n}, with n from 1 to this width. */
export const MAX_SEQUENCE_WIDTH = 12;
/** Code tokens count at their longest allowed code (data dictionary code columns). */
const CODE_MAX: Record<string, number> = { TENANT: 30, FAC: 20, DEPT: 20 };
const TOKEN = /\{(TENANT|FAC|DEPT|YYYY|YY|FY|MM|SEQ:(\d{1,2}))\}/g;

/**
 * BR-NUM-04: GST invoice numbers are at most 16 characters of letters, digits, / and -.
 * The longest possible number is checked, so code tokens count at their maximum length.
 */
export function patternIssues(pattern: string, gstInvoice: boolean): string[] {
  const issues: string[] = [];
  const sequences = [...pattern.matchAll(/\{SEQ:(\d+)\}/g)];
  if (sequences.length === 0) issues.push('no-sequence');
  if (sequences.length > 1) issues.push('repeated-sequence');
  // Same grammar as the allocator (CORE-011): SEQ:[1-9][0-9]?, so no leading zero.
  const validWidth = (n = '') => /^[1-9]\d?$/.test(n) && Number(n) <= MAX_SEQUENCE_WIDTH;
  if (sequences.some(([, n]) => !validWidth(n))) issues.push('invalid-sequence-width');
  const literal = pattern.replace(TOKEN, '');
  if (/[{}]/.test(literal)) issues.push('unknown-token');
  if (!gstInvoice) return issues;
  if (/[^A-Za-z0-9/{}-]/.test(literal)) issues.push('bad-characters');
  let width = literal.length;
  for (const [, token = '', seq] of pattern.matchAll(TOKEN)) {
    width += seq ? Number(seq) : (CODE_MAX[token] ?? TOKEN_WIDTH[token] ?? 0);
  }
  if (width > 16) issues.push('too-long');
  return issues;
}

/** Port for NUM-S01; WEB-006 provides the HTTP adapter from CORE-011. */
export abstract class NumberSeriesApi {
  abstract list(): Promise<NumberSeries[]>;
  /** One series with its last issued number. */
  abstract get(code: string): Promise<NumberSeries>;
  abstract create(input: NewNumberSeries): Promise<NumberSeries>;
  /** BR-NUM-05: only before the first number of the current period. */
  abstract changePattern(code: string, pattern: string): Promise<NumberSeries>;
}

/** Synthetic series only. */
@Injectable()
export class InMemoryNumberSeriesApi extends NumberSeriesApi {
  private readonly series: NumberSeries[] = [
    {
      code: 'UHID',
      module: 'PAT',
      pattern: 'UH{SEQ:8}',
      scope: 'TENANT',
      resetRule: 'NEVER',
      gapFree: false,
      gstInvoice: false,
      lastIssued: 'UH00000042',
    },
    {
      code: 'INV',
      module: 'BIL',
      pattern: 'INV/{FY}/{SEQ:5}',
      scope: 'FACILITY',
      resetRule: 'FINANCIAL_YEAR',
      gapFree: true,
      gstInvoice: true,
      lastIssued: null,
    },
  ];

  async list() {
    return structuredClone(this.series);
  }

  async get(code: string) {
    const found = this.series.find((s) => s.code === code);
    if (!found) throw new NumberSeriesError('not-found');
    return structuredClone(found);
  }

  async create(input: NewNumberSeries) {
    const code = input.code.trim().toUpperCase();
    if (this.series.some((s) => s.code === code)) throw new NumberSeriesError('duplicate-code');
    if (!RESET_RULES.includes(input.resetRule)) throw new NumberSeriesError('invalid-reset-rule');
    if (patternIssues(input.pattern, input.gstInvoice).length)
      throw new NumberSeriesError('invalid-pattern');
    const added: NumberSeries = { ...input, code, lastIssued: null };
    this.series.push(added);
    return structuredClone(added);
  }

  async changePattern(code: string, pattern: string) {
    const target = this.series.find((s) => s.code === code);
    if (!target) throw new NumberSeriesError('not-found');
    if (target.lastIssued !== null) throw new NumberSeriesError('pattern-locked');
    if (patternIssues(pattern, target.gstInvoice).length)
      throw new NumberSeriesError('invalid-pattern');
    target.pattern = pattern;
    return structuredClone(target);
  }
}
