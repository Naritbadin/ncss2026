export type StudentProfileFeedback = {
  message: string;
  sectionId: "identity" | "health" | "addresses" | "family" | "parents" | null;
  sectionLabel: string | null;
};

const sections = {
  addresses: "ที่อยู่",
  family: "ครอบครัว",
  health: "สุขภาพและติดต่อ",
  identity: "ข้อมูลส่วนตัว",
  parents: "ผู้ปกครอง",
} as const;

function feedback(sectionId: Exclude<StudentProfileFeedback["sectionId"], null>, message: string): StudentProfileFeedback {
  return { message, sectionId, sectionLabel: sections[sectionId] };
}

export function studentProfileErrorFeedback(error: unknown): StudentProfileFeedback {
  const code = error instanceof Error ? error.message : "";
  if (code === "INVALID_STUDENT_CITIZEN_ID") {
    return feedback("identity", "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก กรุณาตรวจสอบในหมวดข้อมูลส่วนตัว");
  }
  if (code === "INVALID_STUDENT_BIRTH_DATE" || code === "INVALID_STUDENT_GENDER") {
    return feedback("identity", "วันเกิดหรือเพศไม่ถูกต้อง กรุณาตรวจสอบในหมวดข้อมูลส่วนตัว");
  }
  if (/INVALID_(STUDENT_(NICKNAME|PREFIX_EN|FIRSTNAME_EN|LASTNAME_EN)|ETHNICITY_ID|NATIONALITY_ID|RELIGION_ID)/.test(code)) {
    return feedback("identity", "ข้อมูลส่วนตัวไม่ถูกต้องหรือยาวเกินที่ระบบรองรับ กรุณาตรวจสอบค่าที่กรอก");
  }
  if (/INVALID_(STUDENT_(PHONE|EMAIL|BLOOD_TYPE)|WEIGHT_KG|HEIGHT_CM)/.test(code)) {
    return feedback("health", "ข้อมูลสุขภาพหรือการติดต่อไม่ถูกต้อง กรุณาตรวจสอบรูปแบบเบอร์โทร อีเมล น้ำหนัก และส่วนสูง");
  }
  if (/INVALID_(REGISTERED|CURRENT)_/.test(code)) {
    return feedback("addresses", "ข้อมูลที่อยู่หรือการเดินทางไม่ถูกต้อง กรุณาตรวจสอบรหัสไปรษณีย์ เบอร์โทร และตัวเลขที่กรอก");
  }
  if (/INVALID_(OLDER|YOUNGER|SIBLING|SIBLINGS|FAMILY|PARENTS)_/.test(code)) {
    return feedback("family", "ข้อมูลครอบครัวไม่ถูกต้อง กรุณาตรวจสอบจำนวนและรายได้ที่กรอก");
  }
  if (/INVALID_(FATHER|MOTHER|GUARDIAN)_/.test(code) || code === "PARENT_NAME_REQUIRED") {
    return feedback("parents", "ข้อมูลผู้ปกครองไม่ครบหรือรูปแบบไม่ถูกต้อง หากกรอกข้อมูลส่วนใด กรุณาระบุชื่อผู้ปกครองด้วย");
  }
  return {
    message: "ยังบันทึกไม่ได้ ข้อมูลที่กรอกยังอยู่ในหน้านี้ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง",
    sectionId: null,
    sectionLabel: null,
  };
}
