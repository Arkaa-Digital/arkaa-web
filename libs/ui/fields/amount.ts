/** Rupee amounts in the kit amount field (standard 04 §4): Indian grouping, two decimals. */

const INR = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `1234567.5` reads `12,34,567.50`; no value reads empty. */
export function formatAmount(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '' : INR.format(value);
}

/**
 * The amount typed, ignoring grouping commas and spaces: null when empty, NaN when it is not a
 * non-negative amount with at most two decimals (the field shows an error and keeps the text).
 */
export function parseAmount(text: string): number | null {
  const plain = text.replace(/[,\s]/g, '');
  if (!plain) return null;
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : Number.NaN;
}
