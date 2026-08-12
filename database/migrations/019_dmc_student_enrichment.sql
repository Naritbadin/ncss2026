SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE students
  ADD COLUMN disadvantage_status VARCHAR(255) COLLATE utf8mb4_unicode_ci NULL
  AFTER parents_marital_status;

ALTER TABLE student_parent_mappings
  ADD COLUMN relationship_detail VARCHAR(80) COLLATE utf8mb4_unicode_ci NULL
  AFTER relationship_code;
