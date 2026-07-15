SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE student_health_records
  ADD COLUMN deleted_at DATETIME NULL,
  ADD COLUMN deleted_by_user_id BIGINT NULL,
  ADD COLUMN delete_reason VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL,
  ADD KEY idx_student_health_deleted_year (deleted_at,academic_year_id),
  ADD CONSTRAINT fk_student_health_deleted_by
    FOREIGN KEY (deleted_by_user_id) REFERENCES users(id);

ALTER TABLE home_visit_records
  ADD COLUMN deleted_at DATETIME NULL,
  ADD COLUMN deleted_by_user_id BIGINT NULL,
  ADD COLUMN delete_reason VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL,
  ADD KEY idx_home_visit_deleted_year (deleted_at,academic_year_id),
  ADD CONSTRAINT fk_home_visit_deleted_by
    FOREIGN KEY (deleted_by_user_id) REFERENCES users(id);

ALTER TABLE student_support_cases
  ADD COLUMN deleted_at DATETIME NULL,
  ADD COLUMN deleted_by_user_id BIGINT NULL,
  ADD COLUMN delete_reason VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL,
  ADD KEY idx_student_support_deleted_year (deleted_at,academic_year_id),
  ADD CONSTRAINT fk_student_support_deleted_by
    FOREIGN KEY (deleted_by_user_id) REFERENCES users(id);
