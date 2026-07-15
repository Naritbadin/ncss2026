export const studentCareRecordTypes = ["health", "home-visit", "case"] as const;

export type StudentCareRecordType = (typeof studentCareRecordTypes)[number];

export const studentCareRecordLabels: Record<StudentCareRecordType, string> = {
  case: "เคสช่วยเหลือ",
  health: "บันทึกสุขภาพ",
  "home-visit": "บันทึกเยี่ยมบ้าน",
};

export function isStudentCareRecordType(value: string): value is StudentCareRecordType {
  return studentCareRecordTypes.includes(value as StudentCareRecordType);
}
