import type { RowDataPacket } from "mysql2";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText, pdfYFromTop } from "@/lib/pdf/coordinates";

const TEMPLATE_FILE = "student-attendance-absent.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 166.7;
const ROW_STEP_Y = 19.8;
const TEXT_SIZE = 14;

export type StudentAbsentStatusFilter = "all" | "authorized-late" | "late" | "leave" | "absent";

interface AcademicContextRow extends RowDataPacket {
  buddhist_year: number;
  term_no: number | null;
}

interface StudentAttendanceExceptionRow extends RowDataPacket {
  fullname: string;
  classroom_name: string;
  attendance_status: "ขออนุญาตเข้าสาย" | "สาย" | "ลาป่วย" | "ลากิจ" | "ขาด";
  attendance_note: string | null;
}

interface ReportDateParts {
  weekday: string;
  day: string;
  month: string;
  buddhistYear: string;
}

const THAI_MONTHS = [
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
] as const;

const THAI_WEEKDAYS = [
  "อาทิตย์",
  "จันทร์",
  "อังคาร",
  "พุธ",
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
] as const;

export async function createStudentAttendanceAbsentPdf(
  date: string,
  statusFilter: StudentAbsentStatusFilter,
  teacherUserId?: number,
): Promise<Uint8Array> {
  const [academicContext, attendanceRows, pdfDoc] = await Promise.all([
    getAcademicContext(date),
    getAttendanceRows(date, statusFilter, teacherUserId),
    loadPdfTemplate(TEMPLATE_FILE),
  ]);

  const fonts = await embedThaiFonts(pdfDoc);
  const [templatePage] = pdfDoc.getPages();
  const chunks = chunkRows(attendanceRows, PAGE_ROW_LIMIT);
  const pages = chunks.length
    ? [templatePage, ...(await copyTemplatePages(pdfDoc, chunks.length - 1))]
    : [templatePage];
  const dateParts = getReportDateParts(date);

  pages.forEach((page, pageIndex) => {
    drawHeader(page, fonts.regular, dateParts, academicContext);
    drawRows(
      page,
      fonts.regular,
      chunks[pageIndex] ?? [],
      pageIndex * PAGE_ROW_LIMIT,
    );
  });

  return pdfDoc.save();
}

async function getAcademicContext(date: string): Promise<AcademicContextRow | null> {
  const [rows] = await db.execute<AcademicContextRow[]>(
    `SELECT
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

async function getAttendanceRows(
  date: string,
  statusFilter: StudentAbsentStatusFilter,
  teacherUserId?: number,
): Promise<StudentAttendanceExceptionRow[]> {
  const teacherJoin = teacherUserId
    ? `INNER JOIN classroom_advisors ca
         ON ca.classroom_id = sas.classroom_id
        AND ca.teacher_user_id = :teacherUserId`
    : "";

  const statusWhere = {
    all: "sar.status NOT IN ('มาเรียน', 'กิจกรรม')",
    "authorized-late": "sar.status = 'ขออนุญาตเข้าสาย'",
    late: "sar.status = 'สาย'",
    leave: "sar.status IN ('ลาป่วย', 'ลากิจ')",
    absent: "sar.status = 'ขาด'",
  }[statusFilter];

  const params: Record<string, number | string> = { date };
  if (teacherUserId) params.teacherUserId = teacherUserId;

  const [rows] = await db.execute<StudentAttendanceExceptionRow[]>(
    `SELECT
       CONCAT(COALESCE(s.prefix, ''), s.firstname, ' ', s.lastname) AS fullname,
       c.name AS classroom_name,
       sar.status AS attendance_status,
       sar.note AS attendance_note
     FROM student_attendance_records sar
     INNER JOIN student_attendance_sessions sas
       ON sas.id = sar.session_id
      AND sas.attendance_date = :date
     ${teacherJoin}
     INNER JOIN students s ON s.id = sar.student_id
     INNER JOIN student_enrollments se
       ON se.student_id = s.id
      AND se.classroom_id = sas.classroom_id
      AND se.academic_year_id = sas.academic_year_id
     INNER JOIN classrooms c ON c.id = sas.classroom_id
     WHERE sas.status IN ('submitted', 'locked')
       AND ${statusWhere}
     ORDER BY c.class_level, c.room, se.student_number, s.firstname, s.lastname`,
    params,
  );

  return rows;
}

function drawHeader(
  page: PDFPage,
  font: PDFFont,
  date: ReportDateParts,
  academicContext: AcademicContextRow | null,
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: date.weekday, x: 193.36, y: 75.55 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: date.day, x: 250.84, y: 75.55 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: date.month, x: 307.89, y: 75.55 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: date.buddhistYear, x: 394.12, y: 75.55 });
  drawTopLeftText({
    font,
    page,
    size: TEXT_SIZE,
    text: academicContext?.term_no ?? "-",
    x: 270.67,
    y: 92.97,
  });
  drawTopLeftText({
    font,
    page,
    size: TEXT_SIZE,
    text: academicContext?.buddhist_year ?? "-",
    x: 342.96,
    y: 92.97,
  });
}

function drawRows(
  page: PDFPage,
  font: PDFFont,
  rows: StudentAttendanceExceptionRow[],
  rowOffset: number,
) {
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y;
    const sequence = String(rowOffset + index + 1);

    drawCenteredText(page, sequence, 91.02, y, font);
    drawTopLeftText({ font, maxWidth: 132, page, size: TEXT_SIZE, text: row.fullname, x: 117.15, y });
    drawCenteredText(page, row.classroom_name, 263.04, y, font);

    if (row.attendance_status === "สาย") {
      drawStatusMark(page, 313.99, y);
    }
    if (row.attendance_status === "ลาป่วย" || row.attendance_status === "ลากิจ") {
      drawStatusMark(page, 355.8, y);
    }
    if (row.attendance_status === "ขาด") {
      drawStatusMark(page, 398.48, y);
    }

    drawTopLeftText({ font, maxWidth: 100, page, size: TEXT_SIZE, text: formatNote(row), x: 431.14, y });
  });
}

function drawStatusMark(page: PDFPage, centerX: number, y: number) {
  const centerY = pdfYFromTop(page, y + TEXT_SIZE / 2);
  page.drawLine({
    end: { x: centerX - 0.5, y: centerY - 3 },
    start: { x: centerX - 4, y: centerY },
    thickness: 1.25,
  });
  page.drawLine({
    end: { x: centerX + 5, y: centerY + 4 },
    start: { x: centerX - 0.5, y: centerY - 3 },
    thickness: 1.25,
  });
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
) {
  const width = font.widthOfTextAtSize(text, TEXT_SIZE);
  drawTopLeftText({ font, page, size: TEXT_SIZE, text, x: centerX - width / 2, y });
}

function formatNote(row: StudentAttendanceExceptionRow): string {
  const note = row.attendance_note?.trim();
  if (row.attendance_status === "ขออนุญาตเข้าสาย") {
    return note ? `ขอเข้าสาย ${note}` : "ขออนุญาตเข้าสาย";
  }
  if (row.attendance_status === "ลาป่วย" || row.attendance_status === "ลากิจ") {
    return note ? `${row.attendance_status} ${note}` : row.attendance_status;
  }
  return note ?? "";
}

function getReportDateParts(date: string): ReportDateParts {
  const parsedDate = parseDate(date);
  return {
    weekday: THAI_WEEKDAYS[parsedDate.getUTCDay()],
    day: String(parsedDate.getUTCDate()),
    month: THAI_MONTHS[parsedDate.getUTCMonth()],
    buddhistYear: String(parsedDate.getUTCFullYear() + 543),
  };
}

function parseDate(date: string): Date {
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error("Invalid report date");
  }
  return parsedDate;
}

function chunkRows<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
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
