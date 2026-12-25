/** Date text of the kit date field (standard 04 §4): shown DD-MM-YYYY, held as ISO yyyy-mm-dd. */

export interface CalendarDay {
  iso: string;
  day: number;
  inMonth: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Year, month (1-12) and day of an ISO date. */
export function isoParts(iso: string): [number, number, number] {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return [y, m, d];
}

const toIso = (date: Date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** Keeps up to eight typed digits and places the separators: `05122026` reads `05-12-2026`. */
export function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('-');
}

/** The ISO date of a complete, real DD-MM-YYYY date; null for anything else. */
export function isoFromDisplay(text: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  const valid =
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return valid ? toIso(date) : null;
}

/** DD-MM-YYYY of a real ISO date; empty for null or an impossible date. */
export function displayDate(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!match) return '';
  const text = `${match[3] ?? ''}-${match[2] ?? ''}-${match[1] ?? ''}`;
  return isoFromDisplay(text) ? text : '';
}

/** The ISO date `days` away from `iso`. */
export function shiftIso(iso: string, days: number): string {
  const [y, m, d] = isoParts(iso);
  return toIso(new Date(Date.UTC(y, m - 1, d + days)));
}

/** Today in the device's time zone, as ISO. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Six Monday-first weeks covering `month` (1-12) of `year`, for the calendar popover. */
export function monthGrid(year: number, month: number): CalendarDay[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const weeks: CalendarDay[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: CalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(Date.UTC(year, month - 1, 1 - offset + w * 7 + i));
      week.push({
        iso: toIso(date),
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month - 1,
      });
    }
    weeks.push(week);
  }
  return weeks;
}
