/** Shared roster and confirmed-result policy for screen, CSV, print and PDF. */
export function studentAttendanceReportQuery(view: "daily" | "monthly", teacherScoped = false) {
  return `SELECT s.id,s.student_code,se.student_number,c.id classroom_id,c.name classroom_name,
      CONCAT(COALESCE(s.prefix,''),s.firstname,' ',s.lastname) fullname,
      ${view === "daily" ? "MAX(sar.status)" : "NULL"} status,
      ${view === "daily" ? "MAX(sar.note)" : "NULL"} note,
      COUNT(DISTINCT sas.id) expected_count,COUNT(sar.id) total_count,
      COALESCE(SUM(sar.status='มาเรียน'),0) present_count,
      COALESCE(SUM(sar.status='กิจกรรม'),0) activity_count,
      COALESCE(SUM(sar.status='ขออนุญาตเข้าสาย'),0) authorized_late_count,
      COALESCE(SUM(sar.status='สาย'),0) late_count,
      COALESCE(SUM(sar.status IN ('ลาป่วย','ลากิจ')),0) leave_count,
      COALESCE(SUM(sar.status='ขาด'),0) absent_count
    FROM classrooms c
    INNER JOIN academic_years ay ON ay.id=c.academic_year_id
    INNER JOIN (
      SELECT se.classroom_id,se.student_id FROM student_enrollments se
      INNER JOIN academic_years enrolled_year ON enrolled_year.id=se.academic_year_id
      WHERE (se.status='กำลังศึกษา' OR enrolled_year.is_active=FALSE OR se.exited_at>=:rangeStart)
        AND (se.enrolled_at IS NULL OR se.enrolled_at<:rangeEnd)
        AND (se.exited_at IS NULL OR se.exited_at>=:rangeStart)
        ${view === "daily" ? `AND NOT EXISTS (
          SELECT 1 FROM student_attendance_sessions confirmed
          WHERE confirmed.classroom_id=se.classroom_id
            AND confirmed.status IN ('submitted','locked')
            AND confirmed.attendance_date>=:rangeStart AND confirmed.attendance_date<:rangeEnd
        )` : ""}
      UNION
      SELECT saved.classroom_id,record.student_id FROM student_attendance_sessions saved
      INNER JOIN student_attendance_records record ON record.session_id=saved.id
      WHERE saved.status IN ('submitted','locked')
        AND saved.attendance_date>=:rangeStart AND saved.attendance_date<:rangeEnd
    ) roster ON roster.classroom_id=c.id
    INNER JOIN students s ON s.id=roster.student_id AND s.deleted_at IS NULL
    LEFT JOIN student_enrollments se ON se.student_id=s.id
      AND se.classroom_id=c.id AND se.academic_year_id=c.academic_year_id
    LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id
      AND sas.academic_year_id=c.academic_year_id
      AND sas.attendance_date>=:rangeStart AND sas.attendance_date<:rangeEnd
      AND sas.status IN ('submitted','locked')
    LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
    WHERE (:classroomId IS NULL OR c.id=:classroomId)
      AND ay.starts_on<:rangeEnd AND ay.ends_on>=:rangeStart
      ${teacherScoped ? "AND EXISTS (SELECT 1 FROM classroom_advisors ca WHERE ca.classroom_id=c.id AND ca.teacher_user_id=:teacherUserId)" : ""}
    GROUP BY s.id,s.student_code,se.student_number,s.prefix,s.firstname,s.lastname,c.id,c.name,c.class_level,c.room
    ORDER BY c.class_level,c.room,se.student_number IS NULL,se.student_number,s.student_code`;
}
