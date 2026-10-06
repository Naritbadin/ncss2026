import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";

type Connection = Awaited<ReturnType<typeof db.getConnection>>;

export async function promoteFirstAdvisorIfNeeded(connection: Connection, classroomId: number) {
  const [primaryRows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM classroom_advisors
     WHERE classroom_id=:classroomId AND is_primary=TRUE
     LIMIT 1 FOR UPDATE`,
    { classroomId },
  );
  if (primaryRows[0]) return;

  const [replacementRows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM classroom_advisors
     WHERE classroom_id=:classroomId
     ORDER BY id LIMIT 1 FOR UPDATE`,
    { classroomId },
  );
  if (replacementRows[0]) {
    await connection.execute(
      "UPDATE classroom_advisors SET is_primary=TRUE WHERE id=:id",
      { id: replacementRows[0].id },
    );
  }
}

export async function removeActiveYearAdvisorsAndPromote(
  connection: Connection,
  teacherUserId: number,
) {
  const [assignments] = await connection.execute<RowDataPacket[]>(
    `SELECT ca.classroom_id
     FROM classroom_advisors ca
     INNER JOIN classrooms c ON c.id=ca.classroom_id
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     WHERE ca.teacher_user_id=:teacherUserId
     ORDER BY ca.classroom_id
     FOR UPDATE`,
    { teacherUserId },
  );
  if (assignments.length === 0) return;

  await connection.execute(
    `DELETE ca FROM classroom_advisors ca
     INNER JOIN classrooms c ON c.id=ca.classroom_id
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     WHERE ca.teacher_user_id=:teacherUserId`,
    { teacherUserId },
  );
  for (const classroomId of new Set(assignments.map((row) => Number(row.classroom_id)))) {
    await promoteFirstAdvisorIfNeeded(connection, classroomId);
  }
}
