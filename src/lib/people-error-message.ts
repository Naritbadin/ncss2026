type DatabaseError = Error & {
  code?: string;
};

const messages: Record<string, string> = {
  ACTIVE_YEAR_REQUIRED: "ยังไม่มีปีการศึกษาที่ใช้งานอยู่ กรุณาตั้งค่าปีการศึกษาก่อน",
  ADULT_PREFIX_UNAVAILABLE: "ไม่พบคำนำหน้า นาย หรือ นางสาว ที่เปิดใช้งานในข้อมูลหลัก",
  ADVISOR_MOVE_CONFIRMATION_REQUIRED: "รายชื่อนี้มีครูที่ปรึกษาของห้องอื่น กรุณาตรวจสอบคำเตือนและยืนยันการย้ายอีกครั้ง",
  ADVISOR_MULTIPLE_ASSIGNMENTS_REVIEW_REQUIRED: "พบบุคลากรที่เป็นที่ปรึกษาหลายห้องในปีเดียวกัน กรุณาตรวจสอบและแก้ข้อมูลเดิมก่อนย้าย",
  CLASSROOM_NOT_FOUND: "ไม่พบห้องเรียนที่เลือกในปีการศึกษาปัจจุบัน",
  CLASSROOM_NOT_IN_ACTIVE_YEAR: "ห้องที่เลือกไม่อยู่ในปีการศึกษาปัจจุบัน กรุณาเลือกใหม่",
  CLASSROOM_REQUIRED_FOR_STUDENT_NUMBER: "หากระบุเลขที่ ต้องเลือกห้องเรียนด้วย",
  DUPLICATE_STUDENT_NUMBER: "เลขที่นี้มีนักเรียนคนอื่นใช้แล้ว กรุณาตรวจสอบก่อนบันทึก",
  ENROLLMENT_REMOVAL_REQUIRES_STATUS_CHANGE: "หากนักเรียนย้ายออกหรือพักการเรียน ให้เปลี่ยนสถานะในงานทะเบียนเพื่อเก็บประวัติห้องเดิม",
  INACTIVE_STUDENT_CLASSROOM_DENIED: "นักเรียนที่ไม่ได้กำลังศึกษาไม่สามารถกำหนดห้องหรือเลขที่ได้",
  INACTIVE_ADVISOR_DENIED: "กำหนดห้องที่ปรึกษาได้เฉพาะบุคลากรที่มีสถานะปฏิบัติงาน",
  INVALID_ADVISOR_ASSIGNMENT: "กรุณาระบุครูและเหตุผลในการเปลี่ยนที่ปรึกษา",
  INVALID_PREFIX_SELECTION: "กรุณาเลือกนักเรียนและระบุเหตุผลก่อนยืนยัน",
  INVALID_ROSTER_SELECTION: "กรุณาเลือกห้องเรียนและระบุเหตุผลก่อนบันทึก",
  INVALID_CHILD_COUNT: "จำนวนบุตรต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 255",
  INVALID_EMPLOYMENT_TYPE: "กรุณาเลือกประเภทการจ้างจากรายการ",
  INVALID_OWN_PROFILE: "กรุณากรอกชื่อและนามสกุลให้ครบถ้วน",
  INVALID_POSITION_ID: "กรุณาเลือกตำแหน่งจากข้อมูลหลักก่อนบันทึก",
  INVALID_PREFIX_ID: "กรุณาเลือกคำนำหน้าชื่อจากข้อมูลหลักก่อนบันทึก",
  INVALID_REASON: "กรุณาระบุเหตุผลที่แก้ไข",
  INVALID_SALARY: "เงินเดือนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป และมีทศนิยมไม่เกิน 2 ตำแหน่ง",
  INVALID_STAFF_BIRTH_DATE: "วันเดือนปีเกิดไม่ถูกต้อง กรุณากรอกเป็น วว/ดด/พ.ศ.",
  INVALID_STAFF_CITIZEN_ID: "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก",
  INVALID_STAFF_EMAIL: "รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
  INVALID_STAFF_GENDER: "กรุณาเลือกเพศจากรายการ",
  INVALID_STAFF_PHONE: "รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง กรุณากรอกตัวเลขอย่างน้อย 6 หลัก",
  INVALID_STAFF_PROFILE_DETAILS: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
  INVALID_STAFF_ROLE: "สิทธิ์ผู้ใช้ไม่ถูกต้อง",
  INVALID_STAFF_STATUS: "สถานะบุคลากรไม่ถูกต้อง",
  INVALID_STUDENT_ENROLLMENT: "ข้อมูลการจัดห้องนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
  INVALID_STUDENT_GENDER: "เพศที่เลือกไม่ถูกต้อง",
  INVALID_STUDENT_PROFILE: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
  INVALID_STUDENT_PROFILE_DETAILS: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
  INVALID_TEACHER_PROFILE: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
  INVALID_TRAINING_DATES: "กรุณาระบุวันเริ่มและวันสิ้นสุดการฝึกสอน โดยวันสิ้นสุดต้องไม่ก่อนวันเริ่ม",
  INVALID_USERNAME: "ชื่อผู้ใช้ต้องมี 3–50 ตัว และใช้ได้เฉพาะ a-z, 0-9, จุด ขีดกลาง หรือขีดล่าง",
  LAST_ADMIN_REQUIRED: "ไม่สามารถเปลี่ยนบทบาทผู้ดูแลระบบคนสุดท้ายได้ กรุณาเพิ่มผู้ดูแลระบบอีกคนก่อน",
  MASTER_DATA_NOT_FOUND: "ข้อมูลหลักที่เลือกถูกปิดใช้งานหรือไม่พบ กรุณาเลือกใหม่จากรายการ",
  PRIMARY_ADVISOR_NOT_SELECTED: "ครูที่ปรึกษาหลักต้องอยู่ในรายชื่อครูที่ปรึกษาของห้อง",
  PRIMARY_ADVISOR_REQUIRED: "กรุณาเลือกครูที่ปรึกษาหลัก 1 คน",
  PREFIX_CANDIDATES_CHANGED: "ข้อมูลนักเรียนหรืออายุเปลี่ยนไป กรุณาโหลดรายการใหม่แล้วตรวจสอบอีกครั้ง",
  PARENT_NAME_REQUIRED: "เมื่อระบุข้อมูลบิดา มารดา หรือผู้ปกครอง กรุณากรอกชื่อและนามสกุลด้วย",
  REQUIRED_NUMBER: "กรุณาเลือกข้อมูลจากรายการให้ถูกต้อง",
  STAFF_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
  STUDENT_NOT_FOUND: "ไม่พบข้อมูลนักเรียนที่ต้องการแก้ไข",
  STUDENT_ALREADY_STUDYING_USE_CLASSROOM_FORM: "นักเรียนกำลังศึกษาอยู่แล้ว หากต้องการเปลี่ยนห้องหรือเลขที่ ให้ใช้แบบฟอร์มจัดการห้องเรียน",
  STUDENT_STATUS_CHANGE_USE_LIFECYCLE: "การเปลี่ยนสถานะต้องทำในงานทะเบียนและสถานะ เพื่อเก็บประวัติและจัดห้องให้ครบ",
  STUDENT_EXIT_DATE_OUTSIDE_ENROLLMENT: "วันที่จบหรือจำหน่ายต้องไม่ก่อนวันเริ่มเรียนในห้องนี้ และไม่เกินวันนี้",
  RETURN_CLASSROOM_AND_NUMBER_REQUIRED: "การรับกลับเข้าเรียนต้องเลือกห้องและระบุเลขที่ใหม่",
  ROSTER_CHANGED_RELOAD: "รายชื่อหรือเลขที่ในห้องเปลี่ยนไป กรุณาโหลดรายการใหม่ก่อนจัดเลขที่",
  STUDENT_NUMBER_REQUIRED: "กรุณาระบุเลขที่นักเรียนเมื่อเลือกห้องเรียน",
  TEACHER_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
  TRAINEE_EMPLOYMENT_TYPE_REQUIRED: "นักศึกษาฝึกสอนต้องใช้ประเภทการจ้าง “ลูกจ้างชั่วคราว”",
  TRAINEE_POSITION_REQUIRED: "บทบาทนักศึกษาฝึกสอนต้องใช้ตำแหน่ง “นักศึกษาฝึกสอน” และตำแหน่งนี้ใช้กับบทบาทอื่นไม่ได้",
  USER_NOT_FOUND: "ไม่พบบัญชีผู้ใช้",
};

const dateFields = new Set([
  "INVALID_APPOINTED_DATE",
  "INVALID_CURRENT_POSITION_APPOINTED_DATE",
  "INVALID_EDUCATION_GRADUATION_DATE",
  "INVALID_SCHOOL_START_DATE",
  "INVALID_STAFF_HIRE_DATE",
  "INVALID_STAFF_RETIRE_DATE",
  "INVALID_STUDENT_ADMISSION_DATE",
  "INVALID_STUDENT_GRADUATION_DATE",
  "INVALID_TEACHER_LICENSE_EXPIRES_ON",
  "INVALID_TRAINING_ENDS_ON",
  "INVALID_TRAINING_STARTS_ON",
]);

export function peopleErrorMessage(error: unknown) {
  const databaseError = error as DatabaseError;
  const message = error instanceof Error ? error.message : String(error);

  if (messages[message]) return messages[message];
  if (dateFields.has(message)) {
    return "วันที่ไม่ถูกต้อง กรุณากรอกเป็น วว/ดด/พ.ศ. และตรวจสอบว่าเป็นวันที่ที่มีอยู่จริง";
  }
  if (databaseError?.code === "ER_DUP_ENTRY") {
    return "ชื่อผู้ใช้ รหัสบุคลากร หรือเลขประจำตัวประชาชนซ้ำกับข้อมูลที่มีอยู่ กรุณาตรวจสอบอีกครั้ง";
  }

  return "บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}
