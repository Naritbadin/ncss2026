import type { RowDataPacket } from "mysql2";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText } from "@/lib/pdf/coordinates";

const TEMPLATE_FILE = "student-attendance-day.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 162.28;
const ROW_STEP_Y = 19.8;
const TEXT_SIZE = 14;

type AcademicContextRow = RowDataPacket & {
  buddhist_year: number;
  id: number;
  term_no: number | null;
};

type StudentAttendanceRoomRow = RowDataPacket & {
  absent_count: number;
  activity_count: number;
  authorized_late_count: number;
  classroom_name: string;
  late_count: number;
  leave_count: number;
  present_count: number;
  recorded_count: number;
  session_id: number | null;
  session_status: "draft" | "locked" | "submitted" | null;
  student_count: number;
};

export async function createStudentAttendanceDayPdf(date: string) {
  const academicContext = await getAcademicContext(date);
  const rows = academicContext
    ? await getStudentAttendanceRoomRows(date, academicContext.id)
    : [];
  const pdfDoc = await loadPdfTemplate(TEMPLATE_FILE);
  const fonts = await embedThaiFonts(pdfDoc);
  const [templatePage] = pdfDoc.getPages();
  const chunks = chunkRows(rows, PAGE_ROW_LIMIT);
  const pages = chunks.length
    ? [templatePage, ...(await copyTemplatePages(pdfDoc, chunks.length - 1))]
    : [templatePage];
  const dateParts = thaiDateParts(date);

  pages.forEach((page, pageIndex) => {
    drawHeader(page, fonts.regular, {
      ...dateParts,
      academicYear: academicContext?.buddhist_year ?? "-",
      termNo: academicContext?.term_no ?? "-",
    });
    drawRows(page, fonts.regular, chunks[pageIndex] ?? []);
  });

  return pdfDoc.save();
}

async function getAcademicContext(date: string) {
  const [rows] = await db.execute<AcademicContextRow[]>(
    `SELECT
        ay.id,
        ay.buddhist_year,
        (
          SELECT t.term_no
          FROM terms t
          WHERE t.academic_year_id = ay.id
          ORDER BY (:date BETWEEN t.starts_on AND t.ends_on) DESC, t.is_active DESC, t.term_no
          LIMIT 1
        ) AS term_no
     FROM academic_years ay
     ORDER BY (:date BETWEEN ay.starts_on AND ay.ends_on) DESC, ay.is_active DESC, ay.buddhist_year DESC
     LIMIT 1`,
    { date },
  );

  return rows[0] ?? null;
}

async function getStudentAttendanceRoomRows(date: string, academicYearId: number) {
  const [rows] = await db.execute<StudentAttendanceRoomRow[]>(
    `SELECT
        c.name AS classroom_name,
        COUNT(DISTINCT se.student_id) AS student_count,
        MAX(sas.id) AS session_id,
        MAX(sas.status) AS session_status,
        COUNT(DISTINCT sar.id) AS recorded_count,
        COUNT(DISTINCT CASE WHEN sar.status IN ('มาเรียน', 'กิจกรรม', 'ขออนุญาตเข้าสาย') THEN sar.id END) AS present_count,
        COUNT(DISTINCT CASE WHEN sar.status = 'กิจกรรม' THEN sar.id END) AS activity_count,
        COUNT(DISTINCT CASE WHEN sar.status = 'ขออนุญาตเข้าสาย' THEN sar.id END) AS authorized_late_count,
        COUNT(DISTINCT CASE WHEN sar.status = 'สาย' THEN sar.id END) AS late_count,
        COUNT(DISTINCT CASE WHEN sar.status IN ('ลาป่วย', 'ลากิจ') THEN sar.id END) AS leave_count,
        COUNT(DISTINCT CASE WHEN sar.status = 'ขาด' THEN sar.id END) AS absent_count
     FROM classrooms c
     LEFT JOIN student_enrollments se
       ON se.classroom_id = c.id
      AND se.academic_year_id = c.academic_year_id
      AND se.status = 'กำลังศึกษา'
     LEFT JOIN student_attendance_sessions sas
       ON sas.classroom_id = c.id
      AND sas.attendance_date = :date
     LEFT JOIN student_attendance_records sar
       ON sar.session_id = sas.id
      AND sar.student_id = se.student_id
     WHERE c.academic_year_id = :academicYearId
     GROUP BY c.id, c.name, c.class_level, c.room
     ORDER BY c.class_level, c.room`,
    { academicYearId, date },
  );

  return rows;
}

async function copyTemplatePages(pdfDoc: PDFDocument, count: number) {
  const copiedPages = [];
  for (let index = 0; index < count; index += 1) {
    const [copiedPage] = await pdfDoc.copyPages(pdfDoc, [0]);
    pdfDoc.addPage(copiedPage);
    copiedPages.push(copiedPage);
  }
  return copiedPages;
}

function drawHeader(
  page: PDFPage,
  font: PDFFont,
  values: {
    academicYear: number | string;
    buddhistYear: number;
    day: number;
    dayName: string;
    monthName: string;
    termNo: number | string;
  },
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.dayName, x: 199.31, y: 68.01 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.day, x: 250, y: 70.01 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.monthName, x: 303.41, y: 67.76 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.buddhistYear, x: 394.86, y: 68.45 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.termNo, x: 275.5, y: 88.87 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.academicYear, x: 343.01, y: 88 });
}

function drawRows(page: PDFPage, font: PDFFont, rows: StudentAttendanceRoomRow[]) {
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y;
    const studentCount = Number(row.student_count);
    const presentCount = Number(row.present_count);
    const authorizedLateCount = Number(row.authorized_late_count);
    const lateCount = Number(row.late_count);
    const leaveCount = Number(row.leave_count);
    const absentCount = Number(row.absent_count);
    const attendedCount = presentCount + lateCount;
    const attendanceRate = studentCount ? ((attendedCount / studentCount) * 100).toFixed(2) : "0.00";

    drawCenteredText(page, font, row.classroom_name, 110.02, y);
    drawCenteredText(page, font, authorizedLateCount ? `${presentCount} (${authorizedLateCount})` : presentCount, 195.81, y);
    drawCenteredText(page, font, lateCount, 237.18, y);
    drawCenteredText(page, font, absentCount, 278.99, y);
    drawCenteredText(page, font, leaveCount, 320.36, y);
    drawCenteredText(page, font, studentCount, 362.6, y);
    drawCenteredText(page, font, attendanceRate, 407.02, y);
    drawTopLeftText({
      font,
      maxWidth: 85,
      page,
      size: TEXT_SIZE,
      text: attendanceNote(row),
      x: 442.73,
      y,
    });
  });
}

function drawCenteredText(
  page: PDFPage,
  font: PDFFont,
  text: number | string,
  centerX: number,
  y: number,
) {
  const value = String(text);
  const x = centerX - font.widthOfTextAtSize(value, TEXT_SIZE) / 2;
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: value, x, y });
}

function attendanceNote(row: StudentAttendanceRoomRow) {
  if (!row.session_id) return "ยังไม่ยืนยัน";
  if (row.session_status === "draft") return "ฉบับร่าง";

  const missingCount = Math.max(Number(row.student_count) - Number(row.recorded_count), 0);
  const activityCount = Number(row.activity_count ?? 0);
  const authorizedLateCount = Number(row.authorized_late_count ?? 0);
  const details = [];
  if (activityCount) details.push(`กิจกรรม ${activityCount}`);
  if (authorizedLateCount) details.push(`ขอสาย ${authorizedLateCount}`);
  if (missingCount) details.push(`ข้อมูลไม่ครบ ${missingCount} คน`);
  return details.join(" · ");
}

function thaiDateParts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const monthNames = [
    "",
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
  ];

  return {
    buddhistYear: year + 543,
    day,
    dayName: new Intl.DateTimeFormat("th-TH", {
      timeZone: "Asia/Bangkok",
      weekday: "long",
    })
      .format(new Date(`${date}T12:00:00+07:00`))
      .replace(/^วัน/, ""),
    monthName: monthNames[month] ?? "",
  };
}

function chunkRows<T>(rows: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}
