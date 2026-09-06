import type { RowDataPacket } from "mysql2";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { db } from "@/lib/db";
import { embedThaiFonts, loadPdfTemplate } from "@/lib/pdf/assets";
import { drawTopLeftText, pdfYFromTop } from "@/lib/pdf/coordinates";

const TEMPLATE_FILE = "student-attendance-room-day.pdf";
const PAGE_ROW_LIMIT = 25;
const ROW_START_Y = 155.7;
const ROW_STEP_Y = 19.8;
const TEXT_SIZE = 14;

type ClassroomContextRow = RowDataPacket & {
  buddhist_year: number;
  classroom_name: string;
  term_no: number | null;
};

type StudentAttendanceRow = RowDataPacket & {
  attendance_note: string | null;
  attendance_status: "ขาด" | "กิจกรรม" | "ขออนุญาตเข้าสาย" | "มาเรียน" | "ลากิจ" | "ลาป่วย" | "สาย" | null;
  fullname: string;
  student_number: number | null;
};

export async function createStudentAttendanceRoomDayPdf(
  classroomId: number,
  date: string,
  teacherUserId?: number,
) {
  const classroom = await getClassroomContext(classroomId, date, teacherUserId);
  if (!classroom) return null;

  const rows = await getStudentAttendanceRows(classroomId, date);
  const pdfDoc = await loadPdfTemplate(TEMPLATE_FILE);
  const fonts = await embedThaiFonts(pdfDoc);
  const [templatePage] = pdfDoc.getPages();
  const chunks = chunkRows(rows, PAGE_ROW_LIMIT);
  const pages = chunks.length
    ? [templatePage, ...(await copyTemplatePages(pdfDoc, chunks.length - 1))]
    : [templatePage];
  const dateParts = thaiDateParts(date);
  const summary = summarizeRows(rows);

  pages.forEach((page, pageIndex) => {
    drawHeader(page, fonts.regular, {
      ...dateParts,
      academicYear: classroom.buddhist_year,
      classroomName: classroom.classroom_name.replace(/^ม\./, ""),
      termNo: classroom.term_no ?? "-",
    });
    drawRows(page, fonts.regular, chunks[pageIndex] ?? [], pageIndex * PAGE_ROW_LIMIT);
    drawSummary(page, fonts.regular, summary);
  });

  return pdfDoc.save();
}

async function getClassroomContext(classroomId: number, date: string, teacherUserId?: number) {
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

async function getStudentAttendanceRows(classroomId: number, date: string) {
  const [rows] = await db.execute<StudentAttendanceRow[]>(
    `SELECT
        se.student_number,
        CONCAT(COALESCE(s.prefix, ''), s.firstname, ' ', s.lastname) AS fullname,
        sar.status AS attendance_status,
        sar.note AS attendance_note
     FROM student_enrollments se
     INNER JOIN students s ON s.id = se.student_id AND s.deleted_at IS NULL
     LEFT JOIN student_attendance_sessions sas
       ON sas.classroom_id = se.classroom_id
      AND sas.attendance_date = :date
     LEFT JOIN student_attendance_records sar
       ON sar.session_id = sas.id
      AND sar.student_id = se.student_id
     WHERE se.classroom_id = :classroomId
       AND se.status = 'กำลังศึกษา'
     ORDER BY se.student_number, s.firstname, s.lastname`,
    { classroomId, date },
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
    academicYear: number;
    buddhistYear: number;
    classroomName: string;
    day: number;
    dayName: string;
    monthName: string;
    termNo: number | string;
  },
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.classroomName, x: 329.98, y: 62.25 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.dayName, x: 203.3, y: 85.24 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.day, x: 251.25, y: 85.24 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.monthName, x: 302.93, y: 85.24 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.buddhistYear, x: 393.5, y: 85.24 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.termNo, x: 272.85, y: 103.36 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: values.academicYear, x: 343.82, y: 103.01 });
}

function drawRows(
  page: PDFPage,
  font: PDFFont,
  rows: StudentAttendanceRow[],
  rowOffset: number,
) {
  rows.forEach((row, index) => {
    const y = ROW_START_Y + index * ROW_STEP_Y;
    const sequence = row.student_number ?? rowOffset + index + 1;
    drawCenteredText(page, font, sequence, 91.74, y);
    drawTopLeftText({ font, maxWidth: 130, page, size: TEXT_SIZE, text: row.fullname, x: 117.96, y });
    if (row.attendance_status === "มาเรียน" || row.attendance_status === "กิจกรรม" || row.attendance_status === "ขออนุญาตเข้าสาย") drawStatusMark(page, 259.73, y);
    if (row.attendance_status === "สาย") drawStatusMark(page, 301.54, y);
    if (leaveMark(row.attendance_status)) drawStatusMark(page, 344.73, y);
    if (row.attendance_status === "ขาด") drawStatusMark(page, 386.88, y);
    drawTopLeftText({
      font,
      maxWidth: 116,
      page,
      size: TEXT_SIZE,
      text: attendanceNote(row),
      x: 415.44,
      y,
    });
  });
}

function drawSummary(
  page: PDFPage,
  font: PDFFont,
  summary: ReturnType<typeof summarizeRows>,
) {
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: summary.present, x: 122.58, y: 688.86 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: summary.late, x: 221.51, y: 688.86 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: summary.leave, x: 113.17, y: 706.97 });
  drawTopLeftText({ font, page, size: TEXT_SIZE, text: summary.absent, x: 222.55, y: 706.97 });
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

function leaveMark(status: StudentAttendanceRow["attendance_status"]) {
  return status === "ลาป่วย" || status === "ลากิจ";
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

function attendanceNote(row: StudentAttendanceRow) {
  const note = row.attendance_note?.trim();
  if (!row.attendance_status) return "ยังไม่ยืนยัน";
  if (row.attendance_status === "ขออนุญาตเข้าสาย") {
    return note ? `ขอเข้าสาย: ${note}` : "ขออนุญาตเข้าสาย";
  }
  if (row.attendance_status === "กิจกรรม") {
    return note ? `กิจกรรม: ${note}` : "กิจกรรม";
  }
  if (row.attendance_status === "ลาป่วย" || row.attendance_status === "ลากิจ") {
    return note ? `${row.attendance_status}: ${note}` : row.attendance_status;
  }
  return note ?? "";
}

function summarizeRows(rows: StudentAttendanceRow[]) {
  return {
    absent: rows.filter((row) => row.attendance_status === "ขาด").length,
    late: rows.filter((row) => row.attendance_status === "สาย").length,
    leave: rows.filter(
      (row) => row.attendance_status === "ลาป่วย" || row.attendance_status === "ลากิจ",
    ).length,
    present: rows.filter(
      (row) => row.attendance_status === "มาเรียน" || row.attendance_status === "กิจกรรม" || row.attendance_status === "ขออนุญาตเข้าสาย",
    ).length,
  };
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
