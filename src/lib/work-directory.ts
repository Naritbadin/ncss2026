import type { WorkItemStatus } from "./work-management.ts";

export type WorkDirectoryFilters = {
  assigneeId: number | null;
  endDate: string | null;
  groupId: number | null;
  q: string;
  startDate: string | null;
  status: WorkItemStatus | "all";
  year: number | null;
};

export type IncomingDocumentFilters = {
  groupId: number | null;
  q: string;
  year: number | null;
};

type RawFilters = Record<string, string | string[] | undefined>;
export function directorySearchParams(raw: RawFilters) {
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
}
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function positiveId(value: string | string[] | undefined) {
  const parsed = Number(first(value));
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function date(value: string | string[] | undefined) {
  const parsed = first(value)?.trim() ?? "";
  return datePattern.test(parsed) ? parsed : null;
}

function query(value: string | string[] | undefined) {
  return (first(value) ?? "").trim().slice(0, 120);
}

export function parseWorkDirectoryFilters(raw: RawFilters): WorkDirectoryFilters {
  const startDate = date(raw.startDate);
  const endDate = date(raw.endDate);
  if (startDate && endDate && endDate < startDate) {
    throw new Error("INVALID_WORK_FILTER_DATE_RANGE");
  }

  const rawStatus = first(raw.status);
  const status = rawStatus === "in_progress" || rawStatus === "completed" ? rawStatus : "all";
  return {
    assigneeId: positiveId(raw.assigneeId),
    endDate,
    groupId: positiveId(raw.groupId),
    q: query(raw.q),
    startDate,
    status,
    year: (() => {
      const parsed = Number(first(raw.year));
      return Number.isSafeInteger(parsed) && parsed >= 2400 && parsed <= 3000 ? parsed : null;
    })(),
  };
}

export function parseIncomingDocumentFilters(raw: RawFilters): IncomingDocumentFilters {
  const parsedYear = Number(first(raw.year));
  return {
    groupId: positiveId(raw.groupId),
    q: query(raw.q),
    year: Number.isSafeInteger(parsedYear) && parsedYear >= 2400 && parsedYear <= 3000
      ? parsedYear
      : null,
  };
}

export function workStatusLabel(status: WorkItemStatus) {
  return status === "completed" ? "สำเร็จแล้ว" : "กำลังดำเนินการ";
}
