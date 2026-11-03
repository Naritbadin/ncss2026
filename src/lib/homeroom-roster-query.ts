export function homeroomClassroomQuery() {
  return `SELECT c.id,c.academic_year_id,
      DATE_FORMAT(ay.starts_on,'%Y-%m-%d') starts_on,
      DATE_FORMAT(ay.ends_on,'%Y-%m-%d') ends_on
    FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id
    WHERE c.id=:classroomId FOR UPDATE`;
}

/** Existing historical sessions keep their saved membership, including transfers. */
export function homeroomRosterQuery() {
  const numberExpression = `CASE WHEN sar.student_number_at_check IS NOT NULL THEN sar.student_number_at_check
    WHEN EXISTS (SELECT 1 FROM student_number_changes any_change
      WHERE any_change.student_id=s.id AND any_change.classroom_id=c.id)
    THEN COALESCE((
        SELECT change_number.new_number FROM student_number_changes change_number
        WHERE change_number.student_id=s.id AND change_number.classroom_id=c.id
          AND DATE(change_number.changed_at + INTERVAL 7 HOUR)<=:attendanceDate
        ORDER BY change_number.changed_at DESC,change_number.id DESC LIMIT 1
      ),(
        SELECT initial_number.old_number FROM student_number_changes initial_number
        WHERE initial_number.student_id=s.id AND initial_number.classroom_id=c.id
        ORDER BY initial_number.changed_at,initial_number.id LIMIT 1
      )) ELSE COALESCE(history.student_number,se.student_number) END`;
  return `SELECT s.id,s.id student_id,s.student_code,s.prefix,s.firstname,s.lastname,
      ${numberExpression} student_number,
      COALESCE(sar.status,'มาเรียน') attendance_status,sar.note attendance_note
    FROM classrooms c
    INNER JOIN academic_years ay ON ay.id=c.academic_year_id
    INNER JOIN students s ON s.deleted_at IS NULL
    LEFT JOIN student_enrollments se ON se.student_id=s.id
      AND se.classroom_id=c.id AND se.academic_year_id=c.academic_year_id
      AND (se.enrolled_at IS NULL OR se.enrolled_at<=:attendanceDate)
      AND (se.exited_at IS NULL OR se.exited_at>:attendanceDate)
    LEFT JOIN student_enrollment_history history ON history.student_id=s.id
      AND history.classroom_id=c.id AND history.academic_year_id=c.academic_year_id
      AND history.enrolled_at<=:attendanceDate AND history.exited_at>:attendanceDate
    LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id
      AND sas.academic_year_id=c.academic_year_id AND sas.attendance_date=:attendanceDate
    LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
    WHERE c.id=:classroomId AND :attendanceDate BETWEEN ay.starts_on AND ay.ends_on
      AND (
        (:attendanceDate<=:today AND sas.id IS NOT NULL AND sar.id IS NOT NULL)
        OR ((:attendanceDate=:today OR sas.id IS NULL)
          AND ((se.id IS NOT NULL AND (se.status='กำลังศึกษา' OR se.exited_at IS NOT NULL OR ay.is_active=FALSE))
            OR history.id IS NOT NULL)
          AND NOT EXISTS (
            SELECT 1 FROM student_attendance_sessions saved_elsewhere
            INNER JOIN student_attendance_records saved_record ON saved_record.session_id=saved_elsewhere.id
            WHERE saved_elsewhere.attendance_date=:attendanceDate
              AND saved_elsewhere.classroom_id<>c.id
              AND saved_elsewhere.status IN ('submitted','locked')
              AND saved_record.student_id=s.id
          ))
      )
    ORDER BY ${numberExpression} IS NULL,${numberExpression},s.student_code`;
}
