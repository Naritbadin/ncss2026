import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, monthRange } from "@/lib/school-time";

type DailyRow = RowDataPacket & {
  fullname: string;
  time_in: string | null;
  time_out: string | null;
  status: string;
  is_verified: number;
};

type MonthlyRow = RowDataPacket & {
  fullname: string;
  work_count: number;
  late_count: number;
  leave_count: number;
  official_count: number;
  absent_count: number;
  unknown_count: number;
  total_count: number;
};

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function validDate(value: string | null) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? String(value) : bangkokNow().date;
}

function validMonth(value: string | null) {
  return /^\d{4}-\d{2}$/.test(value ?? "") ? String(value) : bangkokNow().date.slice(0, 7);
}

export async function GET(request: Request) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const url = new URL(request.url);
  const view = url.searchParams.get("view") === "monthly" ? "monthly" : "daily";
  const date = validDate(url.searchParams.get("date"));
  const month = validMonth(url.searchParams.get("month"));
  const selectedMonthRange = monthRange(month)!;
  const baseWhere = user.role === "teacher"
    ? "u.id=:userId"
    : "u.role IN ('teacher','admin') AND u.deleted_at IS NULL";

  const [rows] = view === "daily"
    ? await db.execute<DailyRow[]>(
        `SELECT CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
                ta.time_in,ta.time_out,COALESCE(ta.status,'ยังไม่ลงเวลา') status,COALESCE(ta.is_verified,FALSE) is_verified
         FROM users u
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id AND ta.attendance_date=:date
         WHERE ${baseWhere}
         ORDER BY u.firstname,u.lastname`,
        user.role === "teacher" ? { date, userId: user.id } : { date },
      )
    : await db.execute<MonthlyRow[]>(
        `SELECT CONCAT(u.prefix,u.firstname,' ',u.lastname) fullname,
                SUM(ta.status='มาปฏิบัติงาน') work_count,
                SUM(ta.status='สาย') late_count,
                SUM(ta.status IN ('ลากิจ','ลาป่วย','ลาคลอด','ลาอุปสมบท')) leave_count,
                SUM(ta.status='ไปราชการ') official_count,
                SUM(ta.status='ขาด') absent_count,
                SUM(ta.status='ไม่ทราบสาเหตุ') unknown_count,
                COUNT(ta.id) total_count
         FROM users u
         LEFT JOIN teacher_attendance ta ON ta.teacher_id=u.id
           AND ta.attendance_date >= :monthStart
           AND ta.attendance_date < :monthEnd
         WHERE ${baseWhere}
         GROUP BY u.id,u.prefix,u.firstname,u.lastname
         ORDER BY u.firstname,u.lastname`,
        user.role === "teacher"
          ? { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start, userId: user.id }
          : { monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
      );

  const header = view === "daily"
    ? ["fullname", "time_in", "time_out", "status", "verified"]
    : ["fullname", "work", "late", "leave", "official", "absent", "unknown", "recorded_days", "attendance_rate"];
  const body = rows.map((row) => (
    view === "daily"
      ? [row.fullname, (row as DailyRow).time_in, (row as DailyRow).time_out, (row as DailyRow).status, (row as DailyRow).is_verified ? "yes" : "no"]
      : [
          row.fullname,
          (row as MonthlyRow).work_count,
          (row as MonthlyRow).late_count,
          (row as MonthlyRow).leave_count,
          (row as MonthlyRow).official_count,
          (row as MonthlyRow).absent_count,
          (row as MonthlyRow).unknown_count,
          (row as MonthlyRow).total_count,
          (row as MonthlyRow).total_count
            ? `${Math.round(((Number((row as MonthlyRow).work_count) + Number((row as MonthlyRow).late_count)) / Number((row as MonthlyRow).total_count)) * 100)}%`
            : "0%",
        ]
  ).map(csvCell).join(","));
  const csv = `\uFEFF${[header.join(","), ...body].join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Disposition": `attachment; filename=staff-attendance-${view === "daily" ? date : month}.csv`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
