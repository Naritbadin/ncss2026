export function homeroomClassroomQuery() {
  return `SELECT c.id,c.academic_year_id,
      DATE_FORMAT(ay.starts_on,'%Y-%m-%d') starts_on,
      DATE_FORMAT(ay.ends_on,'%Y-%m-%d') ends_on
    FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id
    WHERE c.id=:classroomId FOR UPDATE`;
}

/** Existing historical sessions keep their saved membership, including transfers. */
export function homeroomRosterQuery() {
  return `SELECT s.id,s.id student_id,s.student_code,s.prefix,s.firstname,s.lastname,se.student_number,
      COALESCE(sar.status,'มาเรียน') attendance_status,sar.note attendance_note
    FROM classrooms c
    INNER JOIN academic_years ay ON ay.id=c.academic_year_id
    INNER JOIN students s ON s.deleted_at IS NULL
    LEFT JOIN student_enrollments se ON se.student_id=s.id
      AND se.classroom_id=c.id AND se.academic_year_id=c.academic_year_id
    LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id
      AND sas.academic_year_id=c.academic_year_id AND sas.attendance_date=:attendanceDate
    LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
    WHERE c.id=:classroomId AND :attendanceDate BETWEEN ay.starts_on AND ay.ends_on
      AND (
        (:attendanceDate<:today AND sas.id IS NOT NULL AND sar.id IS NOT NULL)
        OR ((:attendanceDate=:today OR sas.id IS NULL) AND se.id IS NOT NULL
          AND (se.status='กำลังศึกษา' OR ay.is_active=FALSE))
      )
    ORDER BY se.student_number IS NULL,se.student_number,s.student_code`;
}
