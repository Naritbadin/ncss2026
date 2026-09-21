import type { AnnouncementAudience, AnnouncementKind } from "@/lib/announcements";
import type { AnnouncementStatus } from "@/lib/announcement-data";

export const announcementKindLabel: Record<AnnouncementKind, string> = {
  news: "ข่าวสาร",
  update: "อัปเดตระบบ",
  urgent: "ประกาศด่วน",
};

export const announcementKindStyles: Record<AnnouncementKind, string> = {
  news: "bg-sky-100 text-sky-900 ring-sky-200",
  update: "bg-violet-100 text-violet-900 ring-violet-200",
  urgent: "bg-rose-100 text-rose-800 ring-rose-200",
};

export const announcementAudienceLabel: Record<AnnouncementAudience, string> = {
  all: "ทุกคน",
  staff: "บุคลากร",
  students: "นักเรียน",
};

export const announcementStatusLabel: Record<AnnouncementStatus, string> = {
  archived: "เก็บถาวร",
  draft: "ฉบับร่าง",
  published: "เผยแพร่",
};

export const announcementStatusStyles: Record<AnnouncementStatus, string> = {
  archived: "bg-slate-100 text-slate-700 ring-slate-200",
  draft: "bg-amber-50 text-amber-800 ring-amber-200",
  published: "bg-emerald-50 text-emerald-800 ring-emerald-200",
};
