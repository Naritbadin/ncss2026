SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS student_number_changes (
  id bigint NOT NULL AUTO_INCREMENT,
  student_id bigint NOT NULL,
  academic_year_id bigint NOT NULL,
  classroom_id bigint NOT NULL,
  old_number int NULL,
  new_number int NOT NULL,
  changed_at datetime(6) NOT NULL,
  actor_user_id bigint NULL,
  reason varchar(255) NULL,
  PRIMARY KEY (id),
  KEY idx_student_number_changes_student_room_time (student_id,classroom_id,changed_at,id),
  CONSTRAINT fk_student_number_changes_student FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_number_changes_year FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_student_number_changes_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id),
  CONSTRAINT fk_student_number_changes_actor FOREIGN KEY (actor_user_id) REFERENCES users(id),
  CONSTRAINT chk_student_number_changes_different CHECK (old_number IS NULL OR old_number <> new_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @number_snapshot_column_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema=DATABASE()
    AND table_name='student_attendance_records'
    AND column_name='student_number_at_check'
);
SET @number_snapshot_column_sql = IF(
  @number_snapshot_column_exists=0,
  'ALTER TABLE student_attendance_records ADD COLUMN student_number_at_check int NULL AFTER student_id',
  'SELECT 1'
);
PREPARE number_snapshot_column_stmt FROM @number_snapshot_column_sql;
EXECUTE number_snapshot_column_stmt;
DEALLOCATE PREPARE number_snapshot_column_stmt;

-- Freeze the best available historical number before future renumbering.
-- Older same-day changes cannot be reconstructed if they predate this migration.
UPDATE student_attendance_records sar
JOIN student_attendance_sessions sas ON sas.id=sar.session_id
SET sar.student_number_at_check=COALESCE((
    SELECT history.student_number FROM student_enrollment_history history
    WHERE history.student_id=sar.student_id AND history.classroom_id=sas.classroom_id
      AND history.academic_year_id=sas.academic_year_id
      AND sas.attendance_date>=history.enrolled_at AND sas.attendance_date<history.exited_at
    ORDER BY history.enrolled_at DESC,history.id DESC LIMIT 1
  ),(
    SELECT se.student_number FROM student_enrollments se
    WHERE se.student_id=sar.student_id AND se.classroom_id=sas.classroom_id
      AND se.academic_year_id=sas.academic_year_id LIMIT 1
  ))
WHERE sar.student_number_at_check IS NULL;
