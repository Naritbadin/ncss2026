import type { RowDataPacket } from "mysql2";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText } from "@/lib/pdf/coordinates";
import { monthRange } from "@/lib/school-time";
import { activeStaffInRangeSql } from "@/lib/staff-roster";

const TEMPLATE_FILE = "staff-attendance-month.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 164.1;
const ROW_STEP_Y = 19.8;
const TEXT_SIZE = 14;

type AcademicContextRow = RowDataPacket & {
  buddhist_year: number;
  term_no: number | null;
};

type StaffMonthlyAttendanceRow = RowDataPacket & {
  absent_count: number;
  fullname: string;
  late_count: number;
  leave_count: number;
  official_count: number;
  total_count: number;
  unknown_count: number;
  work_count: number;
};

export async function createStaffAttendanceMonthPdf(month: string) {
  const range = monthRange(month);
  if (!range) return null;

  const [academicContext, rows] = await Promise.all([
    getAcademicContext(range.start),
    getStaffMonthlyAttendanceRows(range.start, range.end),
  ]);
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
      academicYear: academicContext?.buddhist_year ?? "-",
      buddhistYear: monthParts.buddhistYear,
      monthName: monthParts.monthName,
      termNo: academicContext?.term_no ?? "-",
    });
    drawRows(page, fonts.regular, chunks[pageIndex] ?? [], pageIndex * PAGE_ROW_LIMIT);
  });

  return pdfDoc.save();
}

async function getAcademicContext(date: string) {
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

async function getStaffMonthlyAttendanceRows(monthStart: string, monthEnd: string) {
  const [rows] = await db.execute<StaffMonthlyAttendanceRow[]>(
    `SELECT
       CONCAT(COALESCE(u.prefix, ''), u.firstname, ' ', u.lastname) AS fullname,
       SUM(ta.status = 'มาปฏิบัติงาน') AS work_count,
       SUM(ta.status = 'สาย') AS late_count,
       SUM(ta.status = 'ขาด') AS absent_count,
       SUM(ta.status IN ('ลากิจ', 'ลาป่วย', 'ลาคลอด', 'ลาอุปสมบท')) AS leave_count,
       SUM(ta.status = 'ไปราชการ') AS official_count,
       SUM(ta.status = 'ไม่ทราบสาเหตุ') AS unknown_count,
       COUNT(ta.id) AS total_count
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN teacher_attendance ta
       ON ta.teacher_id = u.id
      AND ta.attendance_date >= :monthStart
      AND ta.attendance_date < :monthEnd
     WHERE u.role IN ('teacher', 'admin', 'trainee')
       AND u.deleted_at IS NULL
       AND ${activeStaffInRangeSql("monthStart", "monthEnd")}
     GROUP BY u.id, u.prefix, u.firstname, u.lastname
     ORDER BY u.firstname, u.lastname`,
    { monthEnd, monthStart },
  );

  return rows;
}

function drawHeader(
  page: PDFPage,
  font: PDFFont,
  values: {
    academicYear: number | string;
    buddhistYear: number;
    monthName: string;
    termNo: number | string;
  },
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.monthName, x: 276.54, y: 75.55 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.buddhistYear, x: 364.51, y: 75.55 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.termNo, x: 274.36, y: 94.28 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.academicYear, x: 345.78, y: 94.28 });
}

function drawRows(
  page: PDFPage,
  font: PDFFont,
  rows: StaffMonthlyAttendanceRow[],
  rowOffset: number,
) {
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y;
    const work = Number(row.work_count ?? 0);
    const late = Number(row.late_count ?? 0);
    const absent = Number(row.absent_count ?? 0);
    const leave = Number(row.leave_count ?? 0);
    const total = Number(row.total_count ?? 0);
    const rate = total ? Math.round(((work + late) / total) * 100) : 0;

    drawCenteredText(page, font, rowOffset + index + 1, 83.61, y);
    drawTopLeftText({ font, maxWidth: 121, page, size: TEXT_SIZE, text: row.fullname, x: 109.74, y });
    drawCenteredText(page, font, work, 244.31, y);
    drawCenteredText(page, font, late, 286.99, y);
    drawCenteredText(page, font, absent, 329.67, y);
    drawCenteredText(page, font, leave, 371.48, y);
    drawCenteredText(page, font, rate, 418.95, y);
    drawTopLeftText({ font, maxWidth: 75, page, size: TEXT_SIZE, text: attendanceNote(row), x: 456.83, y });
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

function attendanceNote(row: StaffMonthlyAttendanceRow) {
  const total = Number(row.total_count ?? 0);
  if (!total) return "ไม่มีข้อมูล";

  const notes = [];
  const official = Number(row.official_count ?? 0);
  const unknown = Number(row.unknown_count ?? 0);
  if (official) notes.push(`ราชการ ${official}`);
  if (unknown) notes.push(`ไม่ทราบ ${unknown}`);
  return notes.join(" / ");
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
