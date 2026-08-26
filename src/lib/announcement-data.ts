import type { RowDataPacket } from "mysql2";

import { announcementTargetAudienceFor, canManageAnnouncements, type AnnouncementAudience, type AnnouncementKind } from "@/lib/announcements";
import type { CurrentSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow } from "@/lib/school-time";

export type AnnouncementStatus = "archived" | "draft" | "published";

export type AnnouncementItem = {
  id: number;
  title: string;
  body: string;
  kind: AnnouncementKind;
  audience: AnnouncementAudience;
  status: AnnouncementStatus;
  startsAt: string;
  endsAt: string | null;
  creatorName: string;
};

type AnnouncementRow = RowDataPacket & {
  id: number;
  title: string;
  body: string;
  kind: AnnouncementKind;
  audience: AnnouncementAudience;
  status: AnnouncementStatus;
  starts_at: string;
  ends_at: string | null;
  creator_name: string;
};

function targetAudience(user: CurrentSessionUser) {
  return announcementTargetAudienceFor(user.accountType);
}

function mapAnnouncement(row: AnnouncementRow): AnnouncementItem {
  return {
    audience: row.audience,
    body: row.body,
    creatorName: row.creator_name,
    endsAt: row.ends_at,
    id: Number(row.id),
    kind: row.kind,
    startsAt: row.starts_at,
    status: row.status,
    title: row.title,
  };
}

const announcementSelect = `
  SELECT a.id,a.title,a.body,a.kind,a.audience,a.status,
         DATE_FORMAT(a.starts_at,'%Y-%m-%d %H:%i:%s') starts_at,
         DATE_FORMAT(a.ends_at,'%Y-%m-%d %H:%i:%s') ends_at,
         CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) creator_name
  FROM announcements a
  INNER JOIN users u ON u.id=a.created_by_user_id`;

export async function getPopupAnnouncements(user: CurrentSessionUser) {
  const today = bangkokNow().date;
  const accountJoin = user.accountType === "student"
    ? "d.student_account_id=:accountId"
    : "d.staff_user_id=:accountId";
  const [rows] = await db.execute<AnnouncementRow[]>(
    `${announcementSelect}
     LEFT JOIN announcement_daily_dismissals d
       ON d.announcement_id=a.id AND d.dismissed_on=:today AND ${accountJoin}
     WHERE a.status='published'
       AND a.starts_at<=NOW()
       AND (a.ends_at IS NULL OR a.ends_at>=NOW())
       AND a.audience IN ('all',:targetAudience)
       AND d.id IS NULL
     ORDER BY FIELD(a.kind,'urgent','update','news'),a.starts_at DESC,a.id DESC
     LIMIT 20`,
    { accountId: user.id, targetAudience: targetAudience(user), today },
  );
  return rows.map(mapAnnouncement);
}

export async function getCalendarAnnouncements(user: CurrentSessionUser) {
  const manager = user.accountType === "staff" && canManageAnnouncements(user.role);
  const visibilityClause = manager
    ? "1=1"
    : `a.status='published'
       AND a.starts_at<=NOW()
       AND (a.ends_at IS NULL OR a.ends_at>=DATE_SUB(NOW(),INTERVAL 30 DAY))
       AND a.audience IN ('all',:targetAudience)`;
  const [rows] = await db.execute<AnnouncementRow[]>(
    `${announcementSelect}
     WHERE ${visibilityClause}
     ORDER BY FIELD(a.status,'published','draft','archived'),
              FIELD(a.kind,'urgent','update','news'),a.starts_at DESC,a.id DESC
     LIMIT 50`,
    { targetAudience: targetAudience(user) },
  );
  return rows.map(mapAnnouncement);
}
