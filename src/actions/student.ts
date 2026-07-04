"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { requireStudent } from "@/lib/auth";

function nullableText(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text || null;
}

export async function updateStudentSelfProfileAction(formData: FormData) {
  const student = await requireStudent();
  const nickname = nullableText(formData.get("nickname"));
  const email = nullableText(formData.get("email"));
  const phoneNumber = nullableText(formData.get("primaryPhoneNumber"));
  const lineId = nullableText(formData.get("lineId"));
  const talent = nullableText(formData.get("talent"));

  await db.execute(
    `UPDATE students
     SET nickname = :nickname,
         email = :email,
         primary_phone_number = :phoneNumber,
         line_id = :lineId,
         talent = :talent
     WHERE id = :studentId
      AND deleted_at IS NULL`,
    {
      email,
      lineId,
      nickname,
      phoneNumber,
      studentId: student.studentId,
      talent,
    },
  );

  await db.execute(
    `INSERT INTO audit_logs
      (actor_student_account_id, action, entity_table, entity_id, new_values, reason)
     VALUES (
      :studentAccountId,
      'student_self_profile_update',
      'students',
      :studentId,
      JSON_OBJECT(
        'nickname', :nickname,
        'email', :email,
        'primary_phone_number', :phoneNumber,
        'line_id', :lineId,
        'talent', :talent
      ),
      'student self-service'
     )`,
    {
      email,
      lineId,
      nickname,
      phoneNumber,
      studentAccountId: student.id,
      studentId: student.studentId,
      talent,
    },
  );

  revalidatePath("/student/profile");
  redirect("/student/profile?success=updated");
}
