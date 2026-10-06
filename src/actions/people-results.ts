"use server";

import type { ActionResult } from "@/actions/attendance";
import {
  updateClassroomAdvisorsAdmin,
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
import { peopleErrorMessage } from "@/lib/people-error-message";
import { admitStudentAction, updateStudentLifecycleAction } from "@/actions/registry";
import { requireRole } from "@/lib/auth";
import { staffProfileErrorTarget } from "@/lib/staff-profile-recovery";

export type StaffProfileActionResult = ActionResult & {
  fieldName?: string;
  sectionId?: string;
  sectionLabel?: string;
};

export async function updateStudentLifecycleResult(_previousState: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await updateStudentLifecycleAction(formData);
    return { ok: true, message: "ปรับสถานะนักเรียนเรียบร้อย" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error) };
  }
}

export async function admitStudentResult(_previousState: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await admitStudentAction(formData);
    return { ok: true, message: "รับนักเรียนเข้าเรียบร้อย" };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
      return { ok: false, message: "รหัสนักเรียน เลขประจำตัวประชาชน หรือเลขที่ในห้องเรียนซ้ำ กรุณาตรวจสอบก่อนบันทึก" };
    }
    return { ok: false, message: peopleErrorMessage(error) };
  }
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
  previousState: StaffProfileActionResult,
  formData: FormData,
): Promise<StaffProfileActionResult> {
  void previousState;
  try {
    await updateStaffProfileDetailsAdmin(formData);
    return { ok: true, message: "บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว" };
  } catch (error) {
    return { ok: false, message: peopleErrorMessage(error), ...staffProfileErrorTarget(error) };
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

export async function updateClassroomAdvisorsAdminAction(
  previousState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  void previousState;
  try {
    await updateClassroomAdvisorsAdmin(formData);
    return { ok: true, message: "บันทึกครูที่ปรึกษาของห้องเรียบร้อยแล้ว" };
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
