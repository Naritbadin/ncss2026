/** Shared roster and confirmed-result policy for screen, CSV, print and PDF. */
export function studentAttendanceReportQuery(view: "daily" | "monthly", teacherScoped = false) {
  const expectedCount = view === "daily" ? "COUNT(DISTINCT sas.id)" : `COUNT(DISTINCT CASE WHEN
    sar.id IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM student_enrollments current_enrollment
      WHERE current_enrollment.student_id=s.id AND current_enrollment.classroom_id=c.id
        AND current_enrollment.academic_year_id=c.academic_year_id
        AND sas.attendance_date>=COALESCE(current_enrollment.enrolled_at,ay.starts_on)
        AND (current_enrollment.exited_at IS NULL OR sas.attendance_date<current_enrollment.exited_at)
    )
    OR EXISTS (
      SELECT 1 FROM student_enrollment_history history
      WHERE history.student_id=s.id AND history.classroom_id=c.id
        AND sas.attendance_date>=history.enrolled_at AND sas.attendance_date<history.exited_at
    ) THEN sas.id END)`;
  return `SELECT s.id,s.student_code,
      ${view === "daily" ? "CASE WHEN MAX(sar.student_number_at_check) IS NOT NULL THEN MAX(sar.student_number_at_check) ELSE" : ""}
      CASE WHEN EXISTS (SELECT 1 FROM student_number_changes any_change
        WHERE any_change.student_id=s.id AND any_change.classroom_id=c.id)
      THEN COALESCE((
        SELECT latest_number.new_number FROM student_number_changes latest_number
        WHERE latest_number.student_id=s.id AND latest_number.classroom_id=c.id
          AND DATE(latest_number.changed_at + INTERVAL 7 HOUR)<:rangeEnd
        ORDER BY latest_number.changed_at DESC,latest_number.id DESC LIMIT 1
      ),(
        SELECT initial_number.old_number FROM student_number_changes initial_number
        WHERE initial_number.student_id=s.id AND initial_number.classroom_id=c.id
        ORDER BY initial_number.changed_at,initial_number.id LIMIT 1
      )) ELSE COALESCE((
        SELECT history_number.student_number FROM student_enrollment_history history_number
        WHERE history_number.student_id=s.id AND history_number.classroom_id=c.id
          AND history_number.enrolled_at<:rangeEnd AND history_number.exited_at>=:rangeStart
        ORDER BY history_number.enrolled_at DESC,history_number.id DESC LIMIT 1
      ),se.student_number) END${view === "daily" ? " END" : ""} student_number,
      c.id classroom_id,c.name classroom_name,
      CONCAT(COALESCE(s.prefix,''),s.firstname,' ',s.lastname) fullname,
      ${view === "daily" ? "MAX(sar.status)" : "NULL"} status,
      ${view === "daily" ? "MAX(sar.note)" : "NULL"} note,
      ${expectedCount} expected_count,COUNT(sar.id) total_count,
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
      WHERE (se.status='กำลังศึกษา' OR enrolled_year.is_active=FALSE OR se.exited_at>:rangeStart)
        AND (se.enrolled_at IS NULL OR se.enrolled_at<:rangeEnd)
        AND (se.exited_at IS NULL OR se.exited_at>:rangeStart)
      ${view === "daily" ? `AND NOT EXISTS (
          SELECT 1 FROM student_attendance_sessions confirmed
          WHERE confirmed.classroom_id=se.classroom_id
            AND confirmed.status IN ('submitted','locked')
            AND confirmed.attendance_date>=:rangeStart AND confirmed.attendance_date<:rangeEnd
        ) AND NOT EXISTS (
          SELECT 1 FROM student_attendance_sessions saved_elsewhere
          INNER JOIN student_attendance_records saved_record ON saved_record.session_id=saved_elsewhere.id
          WHERE saved_elsewhere.status IN ('submitted','locked')
            AND saved_elsewhere.attendance_date>=:rangeStart AND saved_elsewhere.attendance_date<:rangeEnd
            AND saved_record.student_id=se.student_id
        )` : ""}
      UNION
      SELECT history.classroom_id,history.student_id FROM student_enrollment_history history
      WHERE history.enrolled_at<:rangeEnd AND history.exited_at>:rangeStart
        ${view === "daily" ? `AND NOT EXISTS (
          SELECT 1 FROM student_attendance_sessions confirmed
          WHERE confirmed.classroom_id=history.classroom_id
            AND confirmed.status IN ('submitted','locked')
            AND confirmed.attendance_date>=:rangeStart AND confirmed.attendance_date<:rangeEnd
        ) AND NOT EXISTS (
          SELECT 1 FROM student_attendance_sessions saved_elsewhere
          INNER JOIN student_attendance_records saved_record ON saved_record.session_id=saved_elsewhere.id
          WHERE saved_elsewhere.status IN ('submitted','locked')
            AND saved_elsewhere.attendance_date>=:rangeStart AND saved_elsewhere.attendance_date<:rangeEnd
            AND saved_record.student_id=history.student_id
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
    ORDER BY c.class_level,c.room,student_number IS NULL,student_number,s.student_code`;
}

/** Daily room totals use the same date-qualified membership as individual reports. */
export function studentAttendanceRoomSummaryQuery() {
  return `SELECT c.id classroom_id,c.name classroom_name,
      COUNT(report.id) student_count,MAX(sas.id) session_id,MAX(sas.status) session_status,
      COALESCE(SUM(report.total_count),0) recorded_count,
      COALESCE(SUM(report.present_count+report.activity_count+report.authorized_late_count),0) present_count,
      COALESCE(SUM(report.activity_count),0) activity_count,
      COALESCE(SUM(report.authorized_late_count),0) authorized_late_count,
      COALESCE(SUM(report.late_count),0) late_count,
      COALESCE(SUM(report.leave_count),0) leave_count,
      COALESCE(SUM(report.absent_count),0) absent_count
    FROM classrooms c
    LEFT JOIN (${studentAttendanceReportQuery("daily")}) report ON report.classroom_id=c.id
    LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id
      AND sas.academic_year_id=c.academic_year_id AND sas.attendance_date=:rangeStart
    WHERE c.academic_year_id=:academicYearId
    GROUP BY c.id,c.name,c.class_level,c.room
    ORDER BY c.class_level,c.room`;
}
