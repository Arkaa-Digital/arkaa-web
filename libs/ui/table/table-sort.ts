export type SortDirection = 'asc' | 'desc';

export interface TableSort {
  key: string;
  direction: SortDirection;
}

/** Header click cycle: ascending, then descending, then back to the source order. */
export function nextSort(current: TableSort | null, key: string): TableSort | null {
  if (current?.key !== key) return { key, direction: 'asc' };
  return current.direction === 'asc' ? { key, direction: 'desc' } : null;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const empty = (value: unknown) => value === null || value === undefined || value === '';

/** Stable client-side sort of loaded rows; empty values always sort last. */
export function sortRows<T extends object>(rows: T[], sort: TableSort | null): T[] {
  if (!sort) return rows;
  const sign = sort.direction === 'asc' ? 1 : -1;
  const value = (row: T) => (row as Record<string, unknown>)[sort.key];
  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (empty(left) || empty(right)) return Number(empty(left)) - Number(empty(right));
    if (typeof left === 'number' && typeof right === 'number') return sign * (left - right);
    return sign * collator.compare(String(left), String(right));
  });
}

export function ariaSort(sort: TableSort | null, key: string): 'ascending' | 'descending' | 'none' {
  if (sort?.key !== key) return 'none';
  return sort.direction === 'asc' ? 'ascending' : 'descending';
}
