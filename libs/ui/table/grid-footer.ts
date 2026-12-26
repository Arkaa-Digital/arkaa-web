/** WEB-035 bulk bar and footer wording (standard 04 §5). */
const count = new Intl.NumberFormat('en-IN');

export function bulkLabel(selected: number): string {
  return `${count.format(selected)} selected`;
}

/** "1-50 of 1,234"; without a total from the source only the loaded range is shown. */
export function rangeLabel(loaded: number, total: number | null): string {
  const range = loaded > 0 ? `1-${count.format(loaded)}` : '0';
  return total === null ? range : `${range} of ${count.format(total)}`;
}
