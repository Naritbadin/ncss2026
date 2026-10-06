SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS student_enrollment_history (
  id bigint NOT NULL AUTO_INCREMENT,
  student_id bigint NOT NULL,
  academic_year_id bigint NOT NULL,
  classroom_id bigint NOT NULL,
  student_number int DEFAULT NULL,
  enrolled_at date NOT NULL,
  exited_at date NOT NULL,
  exit_reason varchar(40) NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_enrollment_history_student_year (student_id,academic_year_id,enrolled_at,exited_at),
  KEY idx_enrollment_history_class_dates (classroom_id,enrolled_at,exited_at),
  CONSTRAINT fk_enrollment_history_student FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_enrollment_history_year FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_enrollment_history_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id),
  CONSTRAINT chk_enrollment_history_dates CHECK (exited_at >= enrolled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
