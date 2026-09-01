import type { RowDataPacket } from "mysql2";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText } from "@/lib/pdf/coordinates";
import { monthRange } from "@/lib/school-time";

const TEMPLATE_FILE = "staff-attendance-personal.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 166.04;
const ROW_STEP_Y = 19.8;
const TEXT_SIZE = 14;

type StaffPersonRow = RowDataPacket & {
  fullname: string;
  position_name: string;
};

type StaffAttendanceHistoryRow = RowDataPacket & {
  admin_note: string | null;
  attendance_date: string;
  status: string;
  time_in: string | null;
  time_out: string | null;
};

export async function createStaffAttendancePersonalPdf(userId: number, month: string) {
  const range = monthRange(month);
  if (!range) return null;

  const [person, history] = await Promise.all([
    getStaffPerson(userId),
    getStaffAttendanceHistory(userId, range.start, range.end),
  ]);
  if (!person) return null;

  const pdfDoc = await loadPdfTemplate(TEMPLATE_FILE);
  const fonts = await embedThaiFonts(pdfDoc);
  const [templatePage] = pdfDoc.getPages();
  const chunks = chunkRows(history, PAGE_ROW_LIMIT);
  const pages = chunks.length
    ? [templatePage, ...(await copyTemplatePages(pdfDoc, chunks.length - 1))]
    : [templatePage];
  const monthParts = thaiMonthParts(month);
  const summary = summarizeHistory(history);

  pages.forEach((page, pageIndex) => {
    drawHeader(page, fonts.regular, {
      buddhistYear: monthParts.buddhistYear,
      fullname: person.fullname,
      monthName: monthParts.monthName,
      positionName: person.position_name,
    });
    drawRows(page, fonts.regular, chunks[pageIndex] ?? []);
    drawSummary(page, fonts.regular, summary);
  });

  return pdfDoc.save();
}

async function getStaffPerson(userId: number) {
  const [rows] = await db.execute<StaffPersonRow[]>(
    `SELECT
       CONCAT(COALESCE(u.prefix, ''), u.firstname, ' ', u.lastname) AS fullname,
       COALESCE(sp.name_th, t.position_name, 'บุคลากร') AS position_name
     FROM users u
     LEFT JOIN teachers t ON t.user_id = u.id AND t.deleted_at IS NULL
     LEFT JOIN staff_positions sp ON sp.id = t.position_id
     WHERE u.id = :userId
       AND u.role IN ('teacher', 'admin', 'trainee')
       AND u.deleted_at IS NULL
     LIMIT 1`,
    { userId },
  );

  return rows[0] ?? null;
}

async function getStaffAttendanceHistory(
  userId: number,
  monthStart: string,
  monthEnd: string,
) {
  const [rows] = await db.execute<StaffAttendanceHistoryRow[]>(
    `SELECT
       DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
       time_in,
       time_out,
       status,
       admin_note
     FROM teacher_attendance
     WHERE teacher_id = :userId
       AND attendance_date >= :monthStart
       AND attendance_date < :monthEnd
     ORDER BY attendance_date`,
    { monthEnd, monthStart, userId },
  );

  return rows;
}

function drawHeader(
  page: PDFPage,
  font: PDFFont,
  values: {
    buddhistYear: number;
    fullname: string;
    monthName: string;
    positionName: string;
  },
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.monthName, x: 284.73, y: 69.19 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.buddhistYear, x: 365.17, y: 69.74 });
  drawTopLeftText({ font, maxWidth: 204, page, size: TEXT_SIZE, text: values.fullname, x: 152.3, y: 88.25 });
  drawTopLeftText({ font, maxWidth: 161, page, size: TEXT_SIZE, text: values.positionName, x: 370.71, y: 88.25 });
}

function drawRows(
  page: PDFPage,
  font: PDFFont,
  rows: StaffAttendanceHistoryRow[],
) {
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y;
    drawTopLeftText({ font, maxWidth: 133, page, size: TEXT_SIZE, text: formatAttendanceDate(row.attendance_date), x: 92.93, y });
    drawTopLeftText({ font, page, size: TEXT_SIZE, text: formatTime(row.time_in), x: 239.45, y });
    drawTopLeftText({ font, page, size: TEXT_SIZE, text: formatTime(row.time_out), x: 292.28, y });
    drawTopLeftText({ font, maxWidth: 116, page, size: TEXT_SIZE, text: attendanceNote(row), x: 415.38, y });
  });
}

function drawSummary(
  page: PDFPage,
  font: PDFFont,
  summary: ReturnType<typeof summarizeHistory>,
) {
  drawCenteredText(page, font, summary.work, 160.67, 678.21);
  drawCenteredText(page, font, summary.official, 285.53, 678.21);
  drawCenteredText(page, font, summary.sickLeave, 403.78, 678.21);
  drawCenteredText(page, font, summary.businessLeave, 128, 696.57);
  drawCenteredText(page, font, summary.maternityLeave, 281.25, 696.57);
  drawCenteredText(page, font, summary.ordinationLeave, 416.08, 696.57);
  drawCenteredText(page, font, summary.absent, 125.12, 714.93);
  drawCenteredText(page, font, summary.unknown, 299.41, 714.93);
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

function summarizeHistory(rows: StaffAttendanceHistoryRow[]) {
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  return {
    absent: count("ขาด"),
    businessLeave: count("ลากิจ"),
    maternityLeave: count("ลาคลอด"),
    official: count("ไปราชการ"),
    ordinationLeave: count("ลาอุปสมบท"),
    sickLeave: count("ลาป่วย"),
    unknown: count("ไม่ทราบสาเหตุ"),
    work: count("มาปฏิบัติงาน") + count("สาย"),
  };
}

function attendanceNote(row: StaffAttendanceHistoryRow) {
  const note = row.admin_note?.trim();
  if (row.status === "มาปฏิบัติงาน") return note ?? "";
  return note ? `${row.status}: ${note}` : row.status;
}

function formatTime(value: string | null) {
  return value ? value.slice(0, 5) : "";
}

function formatAttendanceDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const monthName = thaiMonthNames[month] ?? "";
  const dayName = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
  })
    .format(new Date(`${date}T12:00:00+07:00`))
    .replace(/^วัน/, "");

  return `${dayName} ที่ ${day} ${monthName} ${year + 543}`;
}

function thaiMonthParts(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return {
    buddhistYear: year + 543,
    monthName: thaiMonthNames[monthNumber] ?? "",
  };
}

const thaiMonthNames = [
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
