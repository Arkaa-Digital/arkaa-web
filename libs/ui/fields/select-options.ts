import type { MenuKeyItem } from '../primitives/menu-keys';

/** One choice of the kit select. */
export interface SelectOption extends MenuKeyItem {
  value: string;
  label: string;
  disabled?: boolean;
}

/** More options than this get a search box inside the list (standard 04 §4). */
export const SEARCH_ABOVE = 10;

/**
 * Options whose label contains the query, case and accents ignored; labels that start with it
 * come first, each group in the given order.
 */
export function filterOptions(options: readonly SelectOption[], query: string): SelectOption[] {
  const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
  const wanted = fold(query.trim());
  if (!wanted) return [...options];
  const starts: SelectOption[] = [];
  const contains: SelectOption[] = [];
  for (const option of options) {
    const label = fold(option.label);
    if (label.startsWith(wanted)) starts.push(option);
    else if (label.includes(wanted)) contains.push(option);
  }
  return [...starts, ...contains];
}

/** First enabled index, or -1 when every option is disabled or there are none. */
export function firstEnabled(options: readonly SelectOption[]): number {
  return options.findIndex((option) => !option.disabled);
}

/** The selection after choosing `value`: replaces it, or toggles it in a multi-select. */
export function choose(current: readonly string[], value: string, multiple: boolean): string[] {
  if (!multiple) return [value];
  return current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
}
