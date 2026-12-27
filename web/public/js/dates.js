// Dates are plain "YYYY-MM-DD" strings, as in the desktop app's data file.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_MS = 86400000;

const toDay = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
};
const fromDay = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10);

export function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(toDay(value)) && fromDay(toDay(value)) === value;
}

export function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const addDays = (iso, days) => fromDay(toDay(iso) + days);
export const daysBetween = (from, to) => toDay(to) - toDay(from);
/** 0 = Monday ... 6 = Sunday. 1 Jan 1970 was a Thursday. */
export const weekdayIndex = (iso) => (((toDay(iso) + 3) % 7) + 7) % 7;

function parts(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month: MONTHS[month - 1], day };
}

export function shortDate(iso) {
  const { month, day } = parts(iso);
  return `${day} ${month}`;
}

export function formatDate(iso) {
  return iso ? `${shortDate(iso)} ${parts(iso).year}` : 'No date';
}

export function formatLongDate(iso) {
  return iso ? `${WEEKDAYS[weekdayIndex(iso)]}, ${formatDate(iso)}` : 'No date';
}

export function relativeDate(iso, now = today()) {
  if (!iso) return 'No date';
  const days = daysBetween(now, iso);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 0) return days === -1 ? 'Yesterday' : `${-days} days ago`;
  return `In ${days} days`;
}

/** First Monday on or after 1 September of the current academic year. */
export function termStart(now = today()) {
  const year = Number(now.slice(0, 4));
  let september = `${year}-09-01`;
  if (now < september) september = `${year - 1}-09-01`;
  return addDays(september, (7 - weekdayIndex(september)) % 7);
}

export const dateForTermWeek = (week, weekday, start = termStart()) => addDays(start, (week - 1) * 7 + weekday);
