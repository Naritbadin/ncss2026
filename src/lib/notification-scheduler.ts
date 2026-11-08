import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { notificationSchoolDay, notificationSlotIsDue, shouldRemindCheckIn, shouldRemindCheckOut, type NotificationSlot } from "@/lib/notification-policy";
import { recordNotification } from "@/lib/notifications";
import { bangkokNow, isWeekend } from "@/lib/school-time";
import { activeStaffOnDateSql } from "@/lib/staff-roster";

type StaffRow = RowDataPacket & {
  id: number;
  time_in: string | null;
  time_out: string | null;
  status: string | null;
};

type RoomRow = RowDataPacket & {
  classroom_id: number;
  classroom_name: string;
  advisor_id: number;
  submitted_at: string | null;
};

async function activeStaff(date: string) {
  const [rows] = await db.execute<StaffRow[]>(
    `SELECT u.id,ta.time_in,ta.time_out,ta.status
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:date
     WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','trainee')
       AND ${activeStaffOnDateSql("date")}`,
    { date },
  );
  return rows;
}

async function activeRooms(date: string) {
  const [rows] = await db.execute<RoomRow[]>(
    `SELECT c.id classroom_id,c.name classroom_name,ca.teacher_user_id advisor_id,
            sas.submitted_at
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
     INNER JOIN users u ON u.id=ca.teacher_user_id AND u.deleted_at IS NULL
     LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
     LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.attendance_date=:date
     WHERE u.role IN ('admin','teacher','trainee') AND ${activeStaffOnDateSql("date")}
     ORDER BY c.class_level,c.room,ca.id`,
    { date },
  );
  return rows;
}

export async function runNotificationSlot(slot: NotificationSlot) {
  const now = bangkokNow();
  if (!notificationSlotIsDue(slot, now.time)) return { skipped: "outside_window", created: 0 };

  const [days] = await db.execute<(RowDataPacket & { day_type: string })[]>(
    `SELECT day_type FROM school_calendar WHERE calendar_date=:date LIMIT 1`, { date: now.date },
  );
  if (!notificationSchoolDay(days[0]?.day_type ?? null, isWeekend(now.date))) {
    return { skipped: "holiday", created: 0 };
  }

  const staff = await activeStaff(now.date);
  let created = 0;
  if (slot === "check-in" || slot === "check-out") {
    for (const person of staff) {
      const shouldNotify = slot === "check-in"
        ? shouldRemindCheckIn(person.time_in, person.status)
        : shouldRemindCheckOut(person.time_in, person.time_out);
      if (!shouldNotify) continue;
      await recordNotification({
        accountType: "staff", accountId: person.id,
        category: slot === "check-in" ? "check_in" : "check_out",
        dedupeKey: `${slot}:${now.date}:staff:${person.id}`,
        title: slot === "check-in" ? "อย่าลืมลงเวลาเข้า" : "อย่าลืมลงเวลากลับ",
        body: slot === "check-in" ? "วันนี้ยังไม่พบเวลาเข้า เปิดงานวันนี้เพื่อลงเวลา" : "วันนี้ยังไม่พบเวลากลับ เปิดงานวันนี้เพื่อลงเวลา",
        href: slot === "check-in" ? "/teacher#teacher-check-in" : "/teacher#teacher-check-out",
      });
      created++;
    }
  } else if (slot === "homeroom") {
    for (const room of await activeRooms(now.date)) {
      if (room.submitted_at) continue;
      await recordNotification({
        accountType: "staff", accountId: room.advisor_id, category: "homeroom",
        dedupeKey: `homeroom:${now.date}:room:${room.classroom_id}:staff:${room.advisor_id}`,
        title: `ยังไม่ส่งเช็กชื่อห้อง ${room.classroom_name}`,
        body: "กรุณาตรวจรายชื่อและส่งเช็กชื่อของวันนี้",
        href: `/homeroom?classroomId=${room.classroom_id}`,
      });
      created++;
    }
  } else {
    const [roomCounts] = await db.execute<(RowDataPacket & { total: number; submitted: number })[]>(
      `SELECT COUNT(*) total,COUNT(sas.submitted_at) submitted
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.attendance_date=:date`,
      { date: now.date },
    );
    const checkedIn = staff.filter((person) => Boolean(person.time_in)).length;
    const [recipients] = await db.execute<(RowDataPacket & { id: number; role: string })[]>(
      `SELECT u.id,u.role FROM users u LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
       WHERE u.deleted_at IS NULL AND u.role IN ('admin','executive')
         AND ${activeStaffOnDateSql("date")}`, { date: now.date },
    );
    for (const recipient of recipients) {
      await recordNotification({
        accountType: "staff", accountId: recipient.id, category: "morning_summary",
        dedupeKey: `morning-summary:${now.date}:staff:${recipient.id}`,
        title: "สถานะโรงเรียนช่วงเช้า 09:00 น.",
        body: `เช็กชื่อแล้ว ${Number(roomCounts[0]?.submitted ?? 0)}/${Number(roomCounts[0]?.total ?? 0)} ห้อง · ลงเวลาเข้าแล้ว ${checkedIn}/${staff.length} คน`,
        href: recipient.role === "admin" ? "/admin#daily-operations-overview" : "/executive#daily-operations-overview",
      });
      created++;
    }
  }
  return { skipped: null, created };
}
