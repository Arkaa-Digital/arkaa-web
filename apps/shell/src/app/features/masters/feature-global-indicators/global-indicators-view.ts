import type { IndicatorSummary, IndicatorValue } from '@arkaa/core';

/** Readable module names for the indicator list; module codes are never shown. */
const MODULES: Record<string, string> = {
  PAT: 'Patients',
  BIL: 'Billing',
  OPD: 'Outpatients',
  IPD: 'Inpatients',
  LAB: 'Laboratory',
  PHR: 'Pharmacy',
  MDM: 'Masters',
};

export interface IndicatorItem {
  code: string;
  name: string;
  detail: string;
}

/** The indicators as one list, each with where it is used (DOC-007 06). */
export function indicatorItems(
  groups: readonly { module: string; indicators: IndicatorSummary[] }[],
): IndicatorItem[] {
  return groups.flatMap((group) =>
    group.indicators.map((indicator) => ({
      code: indicator.code,
      name: indicator.name,
      detail: [MODULES[group.module] ?? 'Shared', indicator.locked ? 'system list' : '']
        .filter(Boolean)
        .join(' · '),
    })),
  );
}

const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];

/** Position in words for the order toast: 2 -> "second", 14 -> "number 14". */
export function ordinal(position: number): string {
  return ORDINALS[position - 1] ?? `number ${position}`;
}

/** Codes in their new order after a value is dragged from one index to another. */
export function dropOrder(values: readonly IndicatorValue[], from: number, to: number): string[] {
  const codes = values.map((v) => v.code);
  const [moved] = codes.splice(from, 1);
  if (moved === undefined) return codes;
  codes.splice(Math.max(0, Math.min(to, codes.length)), 0, moved);
  return codes;
}

/** Row menu of a value: system and inactive values cannot be deactivated (BR-MDM-01). */
export function valueActions(value: IndicatorValue, index: number, count: number) {
  return [
    { id: 'edit', label: 'Edit' },
    { id: 'up', label: 'Move up', disabled: index === 0 },
    { id: 'down', label: 'Move down', disabled: index === count - 1 },
    {
      id: 'deactivate',
      label: 'Deactivate',
      danger: true,
      disabled: value.locked || !value.active,
    },
  ];
}
