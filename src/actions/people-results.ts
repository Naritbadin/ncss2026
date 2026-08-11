"use server";

import type { ActionResult } from "@/actions/attendance";
import {
  updateAdvisorAssignmentAdmin,
  updateStudentEnrollmentAdmin,
} from "@/actions/people-assignments";
import {
  updateOwnStaffProfile,
  updateStaffProfileDetailsAdmin,
  updateStudentProfileAdmin,
  updateStudentProfileDetailsAdmin,
  updateTeacherProfileAdmin,
} from "@/actions/people";

function peopleErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const messages: Record<string, string> = {
    ACTIVE_YEAR_REQUIRED: "ยังไม่มีปีการศึกษาที่ใช้งานอยู่ กรุณาตั้งค่าปีการศึกษาก่อน",
    CLASSROOM_NOT_FOUND: "ไม่พบห้องเรียนที่เลือกในปีการศึกษาปัจจุบัน",
    CLASSROOM_REQUIRED_FOR_STUDENT_NUMBER: "หากระบุเลขที่ ต้องเลือกห้องเรียนด้วย",
    DUPLICATE_STUDENT_NUMBER: "เลขที่นี้มีนักเรียนคนอื่นใช้แล้ว กรุณาตรวจสอบก่อนบันทึก",
    INACTIVE_STUDENT_CLASSROOM_DENIED: "นักเรียนที่ไม่ได้กำลังศึกษาไม่สามารถกำหนดห้องหรือเลขที่ได้",
    INACTIVE_ADVISOR_DENIED: "กำหนดห้องที่ปรึกษาได้เฉพาะบุคลากรที่มีสถานะปฏิบัติงาน",
    INVALID_ADVISOR_ASSIGNMENT: "กรุณาระบุครูและเหตุผลในการเปลี่ยนที่ปรึกษา",
    INVALID_OWN_PROFILE: "กรุณากรอกชื่อและนามสกุลให้ครบถ้วน",
    INVALID_STAFF_PROFILE_DETAILS: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STAFF_ROLE: "สิทธิ์ผู้ใช้ไม่ถูกต้อง",
    INVALID_STAFF_STATUS: "สถานะบุคลากรไม่ถูกต้อง",
    LAST_ADMIN_REQUIRED: "ไม่สามารถเปลี่ยนบทบาทผู้ดูแลระบบคนสุดท้ายได้ กรุณาเพิ่มผู้ดูแลระบบอีกคนก่อน",
    INVALID_STUDENT_ENROLLMENT: "ข้อมูลการจัดห้องนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_GENDER: "เพศที่เลือกไม่ถูกต้อง",
    INVALID_STUDENT_PROFILE: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_STUDENT_PROFILE_DETAILS: "ข้อมูลนักเรียนไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    INVALID_TEACHER_PROFILE: "ข้อมูลบุคลากรไม่ครบถ้วน หรือยังไม่ได้กรอกเหตุผล",
    MASTER_DATA_NOT_FOUND: "ไม่พบข้อมูลหลักที่เลือก กรุณาตรวจสอบข้อมูลหลัก",
    PARENT_NAME_REQUIRED: "เมื่อระบุข้อมูลบิดา มารดา หรือผู้ปกครอง กรุณากรอกชื่อและนามสกุลด้วย",
    REQUIRED_NUMBER: "กรุณาเลือกข้อมูลจากรายการให้ถูกต้อง",
    STAFF_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
    STUDENT_NOT_FOUND: "ไม่พบข้อมูลนักเรียนที่ต้องการแก้ไข",
    STUDENT_NUMBER_REQUIRED: "กรุณาระบุเลขที่นักเรียนเมื่อเลือกห้องเรียน",
    TEACHER_NOT_FOUND: "ไม่พบข้อมูลบุคลากรที่ต้องการแก้ไข",
    USER_NOT_FOUND: "ไม่พบบัญชีผู้ใช้",
  };

  return messages[message] ?? "บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง";
}

export async function updateStudentProfileAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentProfileAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStudentProfileDetailsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลพื้นฐานนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateTeacherProfileAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateTeacherProfileAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateOwnStaffProfileAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateOwnStaffProfile(formData);
    return { ok: true, message: "บันทึกโปรไฟล์ของคุณเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStaffProfileDetailsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStaffProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateAdvisorAssignmentAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateAdvisorAssignmentAdmin(formData);
    return { ok: true, message: "บันทึกห้องที่ปรึกษาเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function updateStudentEnrollmentAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateStudentEnrollmentAdmin(formData);
    return { ok: true, message: "บันทึกการจัดห้องนักเรียนเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}
