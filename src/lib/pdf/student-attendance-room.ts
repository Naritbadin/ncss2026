import type { RowDataPacket } from "mysql2";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText } from "@/lib/pdf/coordinates";
import { monthRange } from "@/lib/school-time";

const TEMPLATE_FILE = "student-attendance-room.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 185;
const ROW_STEP_Y = 19.8;
const TEXT_SIZE = 14;

type ClassroomContextRow = RowDataPacket & {
  buddhist_year: number;
  classroom_name: string;
  term_no: number | null;
};

type StudentMonthlyAttendanceRow = RowDataPacket & {
  absent_count: number;
  activity_count: number;
  authorized_late_count: number;
  expected_count: number;
  fullname: string;
  late_count: number;
  leave_count: number;
  present_count: number;
  student_number: number | null;
  total_count: number;
};

export async function createStudentAttendanceRoomPdf(
  classroomId: number,
  month: string,
  teacherUserId?: number,
) {
  const range = monthRange(month);
  if (!range) return null;

  const classroom = await getClassroomContext(classroomId, range.start, teacherUserId);
  if (!classroom) return null;

  const rows = await getStudentMonthlyAttendanceRows(classroomId, range.start, range.end);
  const pdfDoc = await loadPdfTemplate(TEMPLATE_FILE);
  const fonts = await embedThaiFonts(pdfDoc);
  const [templatePage] = pdfDoc.getPages();
  const chunks = chunkRows(rows, PAGE_ROW_LIMIT);
  const pages = chunks.length
    ? [templatePage, ...(await copyTemplatePages(pdfDoc, chunks.length - 1))]
    : [templatePage];
  const monthParts = thaiMonthParts(month);

  pages.forEach((page, pageIndex) => {
    drawHeader(page, fonts.regular, {
      academicYear: classroom.buddhist_year,
      buddhistYear: monthParts.buddhistYear,
      classroomName: classroom.classroom_name.replace(/^ม\./, ""),
      monthName: monthParts.monthName,
      termNo: classroom.term_no ?? "-",
    });
    drawRows(page, fonts.regular, chunks[pageIndex] ?? [], pageIndex * PAGE_ROW_LIMIT);
  });

  return pdfDoc.save();
}

async function getClassroomContext(
  classroomId: number,
  date: string,
  teacherUserId?: number,
) {
  const teacherJoin = teacherUserId
    ? `INNER JOIN classroom_advisors ca
         ON ca.classroom_id = c.id
        AND ca.teacher_user_id = :teacherUserId`
    : "";
  const params: Record<string, number | string> = { classroomId, date };
  if (teacherUserId) params.teacherUserId = teacherUserId;

  const [rows] = await db.execute<ClassroomContextRow[]>(
    `SELECT
       c.name AS classroom_name,
       ay.buddhist_year,
       (
         SELECT t.term_no
         FROM terms t
         WHERE t.academic_year_id = c.academic_year_id
         ORDER BY (:date BETWEEN t.starts_on AND t.ends_on) DESC, t.is_active DESC, t.term_no
         LIMIT 1
       ) AS term_no
     FROM classrooms c
     ${teacherJoin}
     INNER JOIN academic_years ay ON ay.id = c.academic_year_id
     WHERE c.id = :classroomId
     LIMIT 1`,
    params,
  );

  return rows[0] ?? null;
}

async function getStudentMonthlyAttendanceRows(
  classroomId: number,
  monthStart: string,
  monthEnd: string,
) {
  const [rows] = await db.execute<StudentMonthlyAttendanceRow[]>(
    `SELECT
       se.student_number,
       CONCAT(COALESCE(s.prefix, ''), s.firstname, ' ', s.lastname) AS fullname,
       COUNT(DISTINCT sas.id) AS expected_count,
       COUNT(sar.id) AS total_count,
       SUM(sar.status IN ('มาเรียน', 'กิจกรรม', 'ขออนุญาตเข้าสาย')) AS present_count,
       SUM(sar.status = 'กิจกรรม') AS activity_count,
       SUM(sar.status = 'ขออนุญาตเข้าสาย') AS authorized_late_count,
       SUM(sar.status = 'สาย') AS late_count,
       SUM(sar.status IN ('ลาป่วย', 'ลากิจ')) AS leave_count,
       SUM(sar.status = 'ขาด') AS absent_count
     FROM student_enrollments se
     INNER JOIN students s ON s.id = se.student_id AND s.deleted_at IS NULL
     LEFT JOIN student_attendance_sessions sas
       ON sas.classroom_id = se.classroom_id
      AND sas.attendance_date >= :monthStart
      AND sas.attendance_date < :monthEnd
      AND sas.status IN ('submitted', 'locked')
     LEFT JOIN student_attendance_records sar
       ON sar.session_id = sas.id
      AND sar.student_id = se.student_id
     WHERE se.classroom_id = :classroomId
       AND se.status = 'กำลังศึกษา'
     GROUP BY s.id, se.student_number, s.prefix, s.firstname, s.lastname
     ORDER BY se.student_number, s.firstname, s.lastname`,
    { classroomId, monthEnd, monthStart },
  );

  return rows;
}

function drawHeader(
  page: PDFPage,
  font: PDFFont,
  values: {
    academicYear: number;
    buddhistYear: number;
    classroomName: string;
    monthName: string;
    termNo: number | string;
  },
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.classroomName, x: 333.59, y: 74.68 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.monthName, x: 273.93, y: 96.89 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.buddhistYear, x: 362.56, y: 96.89 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.termNo, x: 274.8, y: 113.88 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.academicYear, x: 344.04, y: 115.19 });
}

function drawRows(
  page: PDFPage,
  font: PDFFont,
  rows: StudentMonthlyAttendanceRow[],
  rowOffset: number,
) {
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y;
    const present = Number(row.present_count ?? 0);
    const authorizedLate = Number(row.authorized_late_count ?? 0);
    const late = Number(row.late_count ?? 0);
    const leave = Number(row.leave_count ?? 0);
    const absent = Number(row.absent_count ?? 0);
    const total = Number(row.total_count ?? 0);
    const attendanceRate = total ? `${Math.round(((present + late) / total) * 100)}%` : "-";

    drawCenteredText(page, font, rowOffset + index + 1, 66.2, y);
    drawTopLeftText({ font, maxWidth: 130, page, size: TEXT_SIZE, text: row.fullname, x: 92.32, y });
    drawCenteredText(page, font, authorizedLate ? `${present} (${authorizedLate})` : present, 233.42, y);
    drawCenteredText(page, font, late, 271.31, y);
    drawCenteredText(page, font, leave, 313.12, y);
    drawCenteredText(page, font, absent, 357.54, y);
    drawCenteredText(page, font, attendanceRate, 396.73, y);
    drawTopLeftText({ font, maxWidth: 90, page, size: TEXT_SIZE, text: attendanceNote(row), x: 442.03, y });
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

function attendanceNote(row: StudentMonthlyAttendanceRow) {
  const expected = Number(row.expected_count ?? 0);
  const total = Number(row.total_count ?? 0);
  if (!expected || !total) return "ไม่มีข้อมูล";

  const missing = Math.max(expected - total, 0);
  const activity = Number(row.activity_count ?? 0);
  const authorizedLate = Number(row.authorized_late_count ?? 0);
  const details = [];
  if (activity) details.push(`กิจกรรม ${activity}`);
  if (authorizedLate) details.push(`ขอสาย ${authorizedLate}`);
  if (missing) details.push(`ข้อมูลไม่ครบ ${missing} วัน`);
  return details.join(" · ");
}

function thaiMonthParts(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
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
    monthName: monthNames[monthNumber] ?? "",
  };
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

function chunkRows<T>(rows: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}
