import { addDays, differenceInCalendarDays, format } from 'date-fns';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a YYYY-MM-DD date-only string into a local Date constructed cleanly
 * at noon so date-fns calendar arithmetic never suffers midnight DST edge cases.
 */
export function parseDateOnly(dateStr) {
  if (!dateStr || !DATE_RE.test(dateStr)) {
    throw new Error(`Invalid date-only string: ${dateStr}`);
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * Format a Date object back to YYYY-MM-DD.
 */
export function toDateOnlyString(date) {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Determine "today" as YYYY-MM-DD strictly in the user's configured IANA timezone.
 */
export function getTodayInTimezone(timezone = 'Asia/Kolkata', now = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(now);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to browser timezone if invalid IANA timezone string
  }
  return toDateOnlyString(now);
}

/**
 * Add calendar days to a YYYY-MM-DD string, returning YYYY-MM-DD.
 */
export function addDaysToDate(dateStr, days) {
  const base = parseDateOnly(dateStr);
  return toDateOnlyString(addDays(base, days));
}

/**
 * Signed difference in calendar days: dateA - dateB.
 * Positive when dateA is after dateB.
 */
export function diffDays(dateA, dateB) {
  return differenceInCalendarDays(parseDateOnly(dateA), parseDateOnly(dateB));
}

/**
 * Format main date headers: "Friday, 18 December 2026"
 */
export function formatLongDate(dateStr) {
  if (!dateStr) return '—';
  return format(parseDateOnly(dateStr), 'EEEE, d MMMM yyyy');
}

/**
 * Format compact card dates: "Fri, 18 Dec"
 */
export function formatCompactDate(dateStr) {
  if (!dateStr) return '—';
  return format(parseDateOnly(dateStr), 'EEE, d MMM');
}

/**
 * Format short day-month dates: "18 Dec"
 */
export function formatDayMonth(dateStr) {
  if (!dateStr) return '—';
  return format(parseDateOnly(dateStr), 'd MMM');
}

/**
 * Detect browser default IANA timezone safely.
 */
export function getBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}
