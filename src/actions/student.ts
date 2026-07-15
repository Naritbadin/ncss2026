"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { withTransaction } from "@/lib/db-transaction";
import { requireStudent } from "@/lib/auth";
import { optionalEmail, optionalPhone, optionalText } from "@/lib/form-validation";

export async function updateStudentSelfProfileAction(formData: FormData) {
  const student = await requireStudent();
  const nickname = optionalText(formData.get("nickname"), "STUDENT_NICKNAME", 80);
  const email = optionalEmail(formData.get("email"), "STUDENT_EMAIL");
  const phoneNumber = optionalPhone(formData.get("primaryPhoneNumber"), "STUDENT_PHONE");
  const lineId = optionalText(formData.get("lineId"), "STUDENT_LINE_ID", 80);
  const talent = optionalText(formData.get("talent"), "STUDENT_TALENT", 255);

  await withTransaction(async (connection) => {
    const [result] = await connection.execute(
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
    if (!("affectedRows" in result) || result.affectedRows !== 1) {
      throw new Error("STUDENT_NOT_FOUND");
    }

    await connection.execute(
      `INSERT INTO audit_logs
      (actor_student_account_id, action, entity_table, entity_id, new_values, reason)
       VALUES (
        :studentAccountId,
        'student_self_profile_update',
        'students',
        :studentId,
        JSON_OBJECT('updated_fields',JSON_ARRAY(
          'nickname','email','primary_phone_number','line_id','talent'
        )),
        'student self-service'
       )`,
      {
        studentAccountId: student.id,
        studentId: student.studentId,
      },
    );
  });

  revalidatePath("/student/profile");
  redirect("/student/profile?success=updated");
}
