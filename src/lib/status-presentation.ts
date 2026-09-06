export type StatusIcon = "alert" | "briefcase" | "calendar" | "clock" | "help" | "pending" | "success";
export type StatusTone = "danger" | "info" | "leave" | "muted" | "official" | "review" | "success" | "warning";

type StatusPresentation = {
  icon: StatusIcon;
  tone: StatusTone;
};

const presentations: Record<string, StatusPresentation> = {
  "ขาด": { icon: "alert", tone: "danger" },
  "กิจกรรม": { icon: "briefcase", tone: "official" },
  "ขออนุญาตเข้าสาย": { icon: "clock", tone: "info" },
  "จบการศึกษา": { icon: "success", tone: "info" },
  "จุดแข็ง": { icon: "success", tone: "success" },
  "ตรวจสอบแล้ว": { icon: "success", tone: "success" },
  "ปกติ": { icon: "success", tone: "success" },
  "ปฏิบัติงาน": { icon: "success", tone: "success" },
  "พักการเรียน": { icon: "clock", tone: "warning" },
  "มาปฏิบัติงาน": { icon: "success", tone: "success" },
  "มาเรียน": { icon: "success", tone: "success" },
  "มีปัญหา": { icon: "alert", tone: "danger" },
  "ยืนยันแล้ว": { icon: "success", tone: "success" },
  "ย้ายออก": { icon: "pending", tone: "muted" },
  "ย้ายสถานศึกษา": { icon: "pending", tone: "muted" },
  "รอตรวจสอบ": { icon: "pending", tone: "review" },
  "ลา": { icon: "calendar", tone: "leave" },
  "ลากิจ": { icon: "calendar", tone: "leave" },
  "ลาคลอด": { icon: "calendar", tone: "leave" },
  "ลาป่วย": { icon: "calendar", tone: "leave" },
  "ลาออก": { icon: "pending", tone: "muted" },
  "ลาอุปสมบท": { icon: "calendar", tone: "leave" },
  "สาย": { icon: "clock", tone: "warning" },
  "สิ้นสุดสัญญา": { icon: "pending", tone: "muted" },
  "สำเร็จการศึกษา": { icon: "success", tone: "info" },
  "เสี่ยง": { icon: "clock", tone: "warning" },
  "เกษียณ": { icon: "pending", tone: "muted" },
  "ไปราชการ": { icon: "briefcase", tone: "official" },
  "ควรปรับปรุง": { icon: "clock", tone: "warning" },
  "ยังไม่ยืนยัน": { icon: "pending", tone: "muted" },
  "ยังไม่ลงเวลา": { icon: "pending", tone: "muted" },
  "ยังไม่ส่ง": { icon: "pending", tone: "muted" },
  "ไม่ทราบสาเหตุ": { icon: "pending", tone: "muted" },
  "กำลังศึกษา": { icon: "success", tone: "success" },
};

export function statusPresentation(status: string | null | undefined): StatusPresentation {
  return presentations[status || "ยังไม่ยืนยัน"] ?? { icon: "help", tone: "muted" };
}
