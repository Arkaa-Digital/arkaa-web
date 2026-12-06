/**
 * Calendar date (YYYY-MM-DD) at `now` in an IANA time zone, e.g. a facility's local
 * "today" for effective dates. Falls back to UTC when the zone is missing or unknown.
 */
export function localDate(timeZone: string | null | undefined, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
