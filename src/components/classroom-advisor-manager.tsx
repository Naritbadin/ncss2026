import type { RowDataPacket } from "mysql2";

import {
  ClassroomAdvisorManagerClient,
  type ClassroomAdvisorCandidate,
  type ClassroomAdvisorRoom,
} from "@/components/classroom-advisor-manager-client";
import { db } from "@/lib/db";

type RoomRow = RowDataPacket & {
  id: number;
  name: string;
  class_level: string;
  room: number;
  student_count: number;
  teacher_user_id: number | null;
  advisor_name: string | null;
  is_primary: 0 | 1 | null;
  academic_year_name: string;
};

type CandidateRow = RowDataPacket & {
  user_id: number;
  staff_name: string;
  employee_code: string | null;
  current_classroom_id: number | null;
  current_classroom_name: string | null;
};

export async function ClassroomAdvisorManager({
  initialClassroomId,
}: {
  initialClassroomId: number | null;
}) {
  const [[roomRows], [candidateRows]] = await Promise.all([
    db.execute<RoomRow[]>(
      `SELECT c.id,c.name,c.class_level,c.room,ay.name academic_year_name,
              COUNT(DISTINCT se.student_id) student_count,
              ca.teacher_user_id,ca.is_primary,
              CONCAT(
                COALESCE(NULLIF(t.prefix,''),NULLIF(u.prefix,''),''),
                COALESCE(t.firstname,u.firstname),' ',
                COALESCE(t.lastname,u.lastname)
              ) advisor_name
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       LEFT JOIN student_enrollments se
         ON se.classroom_id=c.id AND se.academic_year_id=ay.id AND se.status='กำลังศึกษา'
       LEFT JOIN classroom_advisors ca ON ca.classroom_id=c.id
       LEFT JOIN users u ON u.id=ca.teacher_user_id AND u.deleted_at IS NULL
       LEFT JOIN teachers t ON t.user_id=u.id AND t.deleted_at IS NULL
       GROUP BY c.id,c.name,c.class_level,c.room,ay.name,
                ca.teacher_user_id,ca.is_primary,u.prefix,u.firstname,u.lastname,
                t.prefix,t.firstname,t.lastname
       ORDER BY FIELD(c.class_level,'ม.1','ม.2','ม.3','ม.4','ม.5','ม.6'),
                c.room,ca.is_primary DESC,ca.id`,
    ),
    db.execute<CandidateRow[]>(
      `SELECT u.id user_id,t.employee_code,
              CONCAT(
                COALESCE(NULLIF(t.prefix,''),NULLIF(u.prefix,''),''),
                COALESCE(t.firstname,u.firstname),' ',
                COALESCE(t.lastname,u.lastname)
              ) staff_name,
              current_assignment.classroom_id current_classroom_id,
              current_assignment.classroom_name current_classroom_name
       FROM users u
       INNER JOIN teachers t ON t.user_id=u.id
       LEFT JOIN (
         SELECT teacher_user_id,classroom_id,classroom_name
         FROM (
           SELECT ca.teacher_user_id,ca.classroom_id,c.name classroom_name,
                  ROW_NUMBER() OVER (
                    PARTITION BY ca.teacher_user_id
                    ORDER BY ca.is_primary DESC,ca.id
                  ) assignment_order
           FROM classroom_advisors ca
           INNER JOIN classrooms c ON c.id=ca.classroom_id
           INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
         ) ranked_assignments
         WHERE assignment_order=1
       ) current_assignment ON current_assignment.teacher_user_id=u.id
       WHERE u.deleted_at IS NULL
         AND u.role IN ('teacher','admin','executive','trainee')
         AND t.deleted_at IS NULL
         AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       ORDER BY t.firstname,u.firstname,t.lastname,u.lastname,u.id`,
    ),
  ]);

  const byRoom = new Map<number, ClassroomAdvisorRoom>();
  for (const row of roomRows) {
    const room = byRoom.get(Number(row.id)) ?? {
      id: Number(row.id),
      name: String(row.name),
      classLevel: String(row.class_level),
      room: Number(row.room),
      studentCount: Number(row.student_count),
      advisors: [],
    };
    if (row.teacher_user_id && row.advisor_name) {
      room.advisors.push({
        userId: Number(row.teacher_user_id),
        name: String(row.advisor_name),
        isPrimary: Boolean(row.is_primary),
      });
    }
    byRoom.set(room.id, room);
  }

  const candidates: ClassroomAdvisorCandidate[] = candidateRows.map((row) => ({
    userId: Number(row.user_id),
    name: String(row.staff_name),
    employeeCode: row.employee_code ? String(row.employee_code) : null,
    currentClassroomId: row.current_classroom_id ? Number(row.current_classroom_id) : null,
    currentClassroomName: row.current_classroom_name ? String(row.current_classroom_name) : null,
  }));

  return (
    <ClassroomAdvisorManagerClient
      academicYearName={String(roomRows[0]?.academic_year_name ?? "ปีการศึกษาปัจจุบัน")}
      candidates={candidates}
      initialClassroomId={initialClassroomId}
      rooms={[...byRoom.values()]}
    />
  );
}
