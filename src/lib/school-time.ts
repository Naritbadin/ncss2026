export const BANGKOK_DATE_SQL = "DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR)";

export function bangkokNow(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function timeToMinutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function normalizeThaiDigits(value: string) {
  const thaiDigits = "๐๑๒๓๔๕๖๗๘๙";
  return value.replace(/[๐-๙]/g, (digit) => String(thaiDigits.indexOf(digit)));
}

export function normalizeDateInput(value: string | null | undefined) {
  const result = normalizeThaiDigits(String(value ?? "").trim());
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(result);
  const thaiMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(result);
  if (!isoMatch && !thaiMatch) return null;

  const year = Number(isoMatch?.[1] ?? thaiMatch?.[3]);
  const normalizedYear = year >= 2400 ? year - 543 : year;
  const month = Number(isoMatch?.[2] ?? thaiMatch?.[2]);
  const day = Number(isoMatch?.[3] ?? thaiMatch?.[1]);
  const candidate = new Date(Date.UTC(normalizedYear, month - 1, day));

  if (
    normalizedYear < 1 ||
    candidate.getUTCFullYear() !== normalizedYear ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }

  return [
    String(normalizedYear).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

export function dateInputValue(value: string | null | undefined) {
  return normalizeDateInput(value) ?? "";
}

export function thaiDateInputValue(value: string | null | undefined) {
  const normalized = normalizeDateInput(value);
  if (!normalized) return "";

  const [year, month, day] = normalized.split("-");
  return `${day}/${month}/${Number(year) + 543}`;
}

export function formatThaiDateTypingInput(value: string) {
  const normalizedDigits = normalizeThaiDigits(value.trim());
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalizedDigits)) {
    return thaiDateInputValue(normalizedDigits);
  }
  if (normalizedDigits.includes("/")) {
    return normalizedDigits
      .split("/", 3)
      .map((part, index) => part.replace(/\D/g, "").slice(0, index < 2 ? 2 : 4))
      .join("/");
  }

  const digits = normalizedDigits.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    .filter(Boolean)
    .join("/");
}

export function monthRange(value: string | null | undefined) {
  const month = String(value ?? "").trim();
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 1 || monthNumber < 1 || monthNumber > 12) return null;

  const start = `${month}-01`;
  const date = new Date(Date.UTC(year, monthNumber, 1));

  return {
    start,
    end: date.toISOString().slice(0, 10),
  };
}

export function normalizeMonthInput(value: string | null | undefined) {
  const month = String(value ?? "").trim();
  return monthRange(month) ? month : null;
}

export function formatThaiDate(value: string | Date) {
  const normalizedValue = typeof value === "string" ? normalizeDateInput(value) ?? value : value;
  const date = typeof normalizedValue === "string" ? new Date(`${normalizedValue}T00:00:00+07:00`) : normalizedValue;
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "full",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

export function formatThaiDateTime(value: string | Date) {
  const date = typeof value === "string"
    ? new Date(`${value.replace(" ", "T").replace(/Z$/, "")}+07:00`)
    : value;
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

export function isWeekend(date: string) {
  const day = new Date(`${date}T12:00:00+07:00`).getUTCDay();
  return day === 0 || day === 6;
}
