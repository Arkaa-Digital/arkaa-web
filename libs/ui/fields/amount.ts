/** Rupee amounts in the kit amount field (standard 04 §4): Indian grouping, two decimals. */

const INR = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `1234567.5` reads `12,34,567.50`; no value reads empty. */
export function formatAmount(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '' : INR.format(value);
}

/**
 * The amount typed, ignoring grouping commas and spaces: null when empty, NaN when it is not a
 * non-negative amount with at most two decimals and at most 13 rupee digits (the field shows an
 * error and keeps the text). The digit limit keeps every amount exact in paise, so a long digit
 * string is refused instead of turning into Infinity or a rounded value.
 */
export function parseAmount(text: string): number | null {
  const plain = text.replace(/[,\s]/g, '');
  if (!plain) return null;
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(plain)) return Number.NaN;
  const value = Number(plain);
  return Number.isFinite(value) ? value : Number.NaN;
}
