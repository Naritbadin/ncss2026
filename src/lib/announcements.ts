import type { StaffRole } from "@/lib/auth";

export const ANNOUNCEMENT_AUDIENCES = ["all", "staff", "students"] as const;
export const ANNOUNCEMENT_KINDS = ["news", "update", "urgent"] as const;

export type AnnouncementAudience = typeof ANNOUNCEMENT_AUDIENCES[number];
export type AnnouncementKind = typeof ANNOUNCEMENT_KINDS[number];

export function canManageAnnouncements(role: StaffRole) {
  return role === "admin" || role === "executive";
}

export function announcementTargetAudienceFor(accountType: "staff" | "student"): Exclude<AnnouncementAudience, "all"> {
  return accountType === "student" ? "students" : "staff";
}

export function announcementAudiencesFor(accountType: "staff" | "student"): AnnouncementAudience[] {
  return ["all", announcementTargetAudienceFor(accountType)];
}

export function normalizeAnnouncementDateTime(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day) ||
    date.getUTCHours() !== Number(hour) ||
    date.getUTCMinutes() !== Number(minute)
  ) {
    return null;
  }
  return `${year}-${month}-${day} ${hour}:${minute}:00`;
}
