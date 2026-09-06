import type { RowDataPacket } from "mysql2";
import { PDFDocument, rgb, type PDFPage } from "pdf-lib";

// impeccable-disable design-system-color: pdf-lib rgb() channels are normalized 0-1 values; rgb(1, 1, 1) is the required white PDF surface.

import { TEACHER_ATTENDANCE_STATUSES, TEACHER_LEAVE_STATUSES } from "@/lib/attendance-status";
import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText, pdfYFromTop } from "@/lib/pdf/coordinates";
import { activeStaffOnDateSql } from "@/lib/staff-roster";
import {
  staffAttendancePageSequences,
  sortStaffAttendanceDayRows,
} from "@/lib/pdf/staff-attendance-day-layout";

const TEMPLATE_FILE = "staff-attendance-day.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 129.88;
const ROW_STEP_Y = 17.35;
const DYNAMIC_TEXT_SIZE = 14;
const MISSING_STATUS = "ยังไม่ลงเวลา";

const STATUS = {
  absent: TEACHER_ATTENDANCE_STATUSES[7],
  businessLeave: TEACHER_ATTENDANCE_STATUSES[2],
  late: TEACHER_ATTENDANCE_STATUSES[1],
  maternityLeave: TEACHER_ATTENDANCE_STATUSES[4],
  ordinationLeave: TEACHER_ATTENDANCE_STATUSES[5],
  official: TEACHER_ATTENDANCE_STATUSES[6],
  sickLeave: TEACHER_ATTENDANCE_STATUSES[3],
  unknown: TEACHER_ATTENDANCE_STATUSES[8],
  work: TEACHER_ATTENDANCE_STATUSES[0],
} as const;

type StaffAttendanceDayRow = RowDataPacket & {
  admin_note: string | null;
  attendance_id: number | null;
  fullname: string;
  status: string;
  time_in: string | null;
  time_out: string | null;
};

export async function createStaffAttendanceDayPdf(date: string, userId?: number) {
  const rows = await getStaffAttendanceRows(date, userId);
  const pdfDoc = await loadPdfTemplate(TEMPLATE_FILE);
  const fonts = await embedThaiFonts(pdfDoc);
  const [templatePage] = pdfDoc.getPages();
  const chunks = chunkRows(rows, PAGE_ROW_LIMIT);
  const pages = chunks.length
    ? [templatePage, ...(await copyTemplatePages(pdfDoc, chunks.length - 1))]
    : [templatePage];
  const summary = summarizeRows(rows);
  const dateParts = thaiDateParts(date);

  pages.forEach((page, pageIndex) => {
    drawHeader(page, fonts.regular, dateParts);
    drawRows(page, fonts.regular, chunks[pageIndex] ?? [], pageIndex * PAGE_ROW_LIMIT);
    drawSummary(page, fonts.regular, summary);
  });

  return pdfDoc.save();
}

async function getStaffAttendanceRows(date: string, userId?: number) {
  const baseWhere = userId
    ? "u.id=:userId"
    : `u.role IN ('teacher','admin','trainee')
       AND u.deleted_at IS NULL
       AND ${activeStaffOnDateSql("date")}`;
  const [rows] = await db.execute<StaffAttendanceDayRow[]>(
    `SELECT
        ta.id AS attendance_id,
        CONCAT(COALESCE(u.prefix,''), u.firstname, ' ', u.lastname) AS fullname,
        ta.time_in,
        ta.time_out,
        COALESCE(ta.status, :missingStatus) AS status,
        ta.admin_note
     FROM users u
     LEFT JOIN teachers t
       ON t.user_id = u.id
      AND t.deleted_at IS NULL
     LEFT JOIN teacher_attendance ta
       ON ta.teacher_id = u.id
      AND ta.attendance_date = :date
     WHERE ${baseWhere}`,
    userId ? { date, missingStatus: MISSING_STATUS, userId } : { date, missingStatus: MISSING_STATUS },
  );

  return sortStaffAttendanceDayRows(rows);
}

async function copyTemplatePages(pdfDoc: PDFDocument, count: number) {
  if (count <= 0) return [];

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
  font: Parameters<typeof drawTopLeftText>[0]["font"],
  dateParts: ReturnType<typeof thaiDateParts>,
) {
  drawTopLeftText({ font, page, size: DYNAMIC_TEXT_SIZE, text: dateParts.dayName, x: 227.34, y: 62.65 });
  drawTopLeftText({ font, page, size: DYNAMIC_TEXT_SIZE, text: dateParts.day, x: 279.77, y: 62.65 });
  drawTopLeftText({ font, page, size: DYNAMIC_TEXT_SIZE, text: dateParts.monthName, x: 323.02, y: 61.95 });
  drawTopLeftText({ font, page, size: DYNAMIC_TEXT_SIZE, text: dateParts.buddhistYear, x: 387.32, y: 62.3 });
}

function drawRows(
  page: PDFPage,
  font: Parameters<typeof drawTopLeftText>[0]["font"],
  rows: StaffAttendanceDayRow[],
  rowOffset: number,
) {
  const size = DYNAMIC_TEXT_SIZE;
  clearSequenceColumn(page);
  const pageIndex = Math.floor(rowOffset / PAGE_ROW_LIMIT);
  const sequences = staffAttendancePageSequences(rowOffset + rows.length, pageIndex, PAGE_ROW_LIMIT);
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y + (index >= 16 ? -0.3 : 0);
    drawSequence(page, font, sequences[index]!, y);
    drawTopLeftText({ font, maxWidth: 140, page, size, text: row.fullname, x: 71.63, y });
    drawTopLeftText({ font, page, size, text: formatTime(row.time_in), x: 220.37, y });
    drawTopLeftText({ font, page, size, text: formatTime(row.time_out), x: 276.45, y });
    drawTopLeftText({ font, maxWidth: 126, page, size, text: attendanceNote(row), x: 400.81, y });
  });
}

function clearSequenceColumn(page: PDFPage) {
  for (let index = 0; index < PAGE_ROW_LIMIT; index += 1) {
    const y = ROW_START_Y + index * ROW_STEP_Y + (index >= 16 ? -0.3 : 0);
    page.drawRectangle({
      color: rgb(1, 1, 1),
      height: 14,
      width: 17,
      x: 45.5,
      y: pdfYFromTop(page, y + 15.5),
    });
  }
}

function drawSequence(
  page: PDFPage,
  font: Parameters<typeof drawTopLeftText>[0]["font"],
  sequence: number,
  y: number,
) {
  const value = String(sequence);
  const x = 54 - font.widthOfTextAtSize(value, DYNAMIC_TEXT_SIZE) / 2;
  drawTopLeftText({ font, page, size: DYNAMIC_TEXT_SIZE, text: value, x, y });
}

function drawSummary(
  page: PDFPage,
  font: Parameters<typeof drawTopLeftText>[0]["font"],
  summary: ReturnType<typeof summarizeRows>,
) {
  const size = DYNAMIC_TEXT_SIZE;
  const yNudge = -11;
  drawTopLeftText({ font, page, size, text: summary.total, x: 143.81, y: 592.07 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.present, x: 317.48, y: 591.74 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.official, x: 443.34, y: 591.74 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.sickLeave, x: 88.19, y: 610.8 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.businessLeave, x: 286.18, y: 609.44 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.maternityLeave, x: 442.66, y: 610.8 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.ordinationLeave, x: 106.56, y: 628.49 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.absent, x: 284.14, y: 627.81 + yNudge });
  drawTopLeftText({ font, page, size, text: summary.unknown, x: 459.67, y: 628.49 + yNudge });
}

function summarizeRows(rows: StaffAttendanceDayRow[]) {
  return {
    absent: countStatus(rows, STATUS.absent),
    businessLeave: countStatus(rows, STATUS.businessLeave),
    maternityLeave: countStatus(rows, STATUS.maternityLeave),
    official: countStatus(rows, STATUS.official),
    ordinationLeave: countStatus(rows, STATUS.ordinationLeave),
    present: rows.filter((row) => row.status === STATUS.work || row.status === STATUS.late).length,
    sickLeave: countStatus(rows, STATUS.sickLeave),
    total: rows.length,
    unknown: countStatus(rows, STATUS.unknown),
  };
}

function countStatus(rows: StaffAttendanceDayRow[], status: string) {
  return rows.filter((row) => row.status === status).length;
}

function attendanceNote(row: StaffAttendanceDayRow) {
  const note = row.admin_note?.trim();
  if (note) return note;
  if (row.status === STATUS.work) return "";
  if (row.status === STATUS.late) return STATUS.late;
  if (TEACHER_LEAVE_STATUSES.includes(row.status as (typeof TEACHER_LEAVE_STATUSES)[number])) return row.status;
  if ([STATUS.official, STATUS.absent, STATUS.unknown, MISSING_STATUS].includes(row.status)) return row.status;
  return "";
}

function formatTime(value: string | null) {
  return value ? value.slice(0, 5) : "";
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
    }).format(new Date(`${date}T12:00:00+07:00`)).replace(/^วัน/, ""),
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
