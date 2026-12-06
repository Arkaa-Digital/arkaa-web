/**
 * Calendar date (YYYY-MM-DD) at `now` in an IANA time zone, e.g. a facility's local
 * "today" for effective dates. Built from the formatted date parts, so the result does not
 * depend on a locale's text layout. Falls back to UTC when the zone is missing or unknown.
 */
export function localDate(timeZone: string | null | undefined, now: Date = new Date()): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  const year = part('year').padStart(4, '0');
  return `${year}-${part('month').padStart(2, '0')}-${part('day').padStart(2, '0')}`;
}
