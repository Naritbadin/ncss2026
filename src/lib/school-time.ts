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

export function normalizeDateInput(value: string | null | undefined) {
  const result = String(value ?? "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(result);
  if (!match) return null;

  const year = Number(match[1]);
  const normalizedYear = year >= 2400 ? year - 543 : year;
  return `${String(normalizedYear).padStart(4, "0")}-${match[2]}-${match[3]}`;
}

export function dateInputValue(value: string | null | undefined) {
  return normalizeDateInput(value) ?? "";
}

export function monthRange(value: string | null | undefined) {
  const month = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(month)) return null;

  const start = `${month}-01`;
  const date = new Date(`${start}T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);

  return {
    start,
    end: date.toISOString().slice(0, 10),
  };
}

export function formatThaiDate(value: string | Date) {
  const normalizedValue = typeof value === "string" ? normalizeDateInput(value) ?? value : value;
  const date = typeof normalizedValue === "string" ? new Date(`${normalizedValue}T00:00:00+07:00`) : normalizedValue;
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "full",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

export function isWeekend(date: string) {
  const day = new Date(`${date}T12:00:00+07:00`).getUTCDay();
  return day === 0 || day === 6;
}
