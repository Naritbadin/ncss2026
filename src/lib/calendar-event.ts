import { normalizeDateInput } from "./school-time.ts";

const bangkokDateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "long",
  timeZone: "Asia/Bangkok",
  year: "numeric",
});

function isoDateToUtcMilliseconds(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function normalizeIsoDate(value: string | null | undefined) {
  const candidate = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
  return normalizeDateInput(candidate);
}

export function nextCalendarDate(value: string) {
  const normalized = normalizeIsoDate(value);
  if (!normalized) return "";
  const next = new Date(isoDateToUtcMilliseconds(normalized));
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export function calendarEventTotalDays(eventDate: string, endDate: string | null | undefined) {
  const start = normalizeIsoDate(eventDate);
  const end = normalizeIsoDate(endDate) ?? start;
  if (!start || !end || end < start) return 0;
  return Math.floor((isoDateToUtcMilliseconds(end) - isoDateToUtcMilliseconds(start)) / 86_400_000) + 1;
}

export function calendarEventDayNumber(
  eventDate: string,
  endDate: string | null | undefined,
  currentDate: string,
) {
  const start = normalizeIsoDate(eventDate);
  const end = normalizeIsoDate(endDate) ?? start;
  const current = normalizeIsoDate(currentDate);
  const totalDays = calendarEventTotalDays(eventDate, endDate);
  if (!start || !end || !current || !totalDays || current < start || current > end) return null;
  return Math.floor((isoDateToUtcMilliseconds(current) - isoDateToUtcMilliseconds(start)) / 86_400_000) + 1;
}

export function formatCalendarEventDateRange(eventDate: string, endDate: string | null | undefined) {
  const start = normalizeIsoDate(eventDate);
  const end = normalizeIsoDate(endDate);
  if (!start) return eventDate;

  const startLabel = bangkokDateFormatter.format(new Date(`${start}T00:00:00+07:00`));
  if (!end || end === start) return startLabel;

  const endLabel = bangkokDateFormatter.format(new Date(`${end}T00:00:00+07:00`));
  return `${startLabel} – ${endLabel} · ${calendarEventTotalDays(start, end)} วัน`;
}
