export const PDF_REPORTS = {
  staffDay: {
    label: "PDF ลงเวลารายวัน",
    template: "staff-attendance-day.pdf",
    endpoint: "/reports/pdf/staff-attendance-day",
  },
  staffMonth: {
    label: "PDF สรุปรายเดือน",
    template: "staff-attendance-month.pdf",
    endpoint: "/reports/pdf/staff-attendance-month",
  },
  staffPersonal: {
    label: "PDF รายบุคคล",
    template: "staff-attendance-personal.pdf",
    endpoint: "/reports/pdf/staff-attendance-personal",
  },
  studentRoomDay: {
    label: "PDF รายห้องรายวัน",
    template: "student-attendance-room-day.pdf",
    endpoint: "/reports/pdf/student-attendance-room-day",
  },
  studentAbsent: {
    label: "PDF สาย / ลา / ขาด",
    template: "student-attendance-absent.pdf",
    endpoint: "/reports/pdf/student-attendance-absent",
  },
  studentDay: {
    label: "PDF ภาพรวมทุกห้อง",
    template: "student-attendance-day.pdf",
    endpoint: "/reports/pdf/student-attendance-day",
  },
  studentRoom: {
    label: "PDF รายห้องรายเดือน",
    template: "student-attendance-room.pdf",
    endpoint: "/reports/pdf/student-attendance-room",
  },
} as const;

export type PdfReportKey = keyof typeof PDF_REPORTS;
