SET NAMES utf8mb4;
SET time_zone = '+07:00';

SET @active_number_column_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema=DATABASE()
    AND table_name='student_enrollments'
    AND column_name='active_student_number'
);
SET @active_number_column_sql = IF(
  @active_number_column_exists=0,
  'ALTER TABLE student_enrollments ADD COLUMN active_student_number INT GENERATED ALWAYS AS (CASE WHEN status=''กำลังศึกษา'' THEN student_number ELSE NULL END) STORED',
  'SELECT 1'
);
PREPARE active_number_column_stmt FROM @active_number_column_sql;
EXECUTE active_number_column_stmt;
DEALLOCATE PREPARE active_number_column_stmt;

SET @active_number_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE()
    AND table_name='student_enrollments'
    AND index_name='uq_student_enrollments_class_active_number'
);
SET @active_number_index_sql = IF(
  @active_number_index_exists=0,
  'ALTER TABLE student_enrollments ADD UNIQUE KEY uq_student_enrollments_class_active_number (classroom_id,active_student_number)',
  'SELECT 1'
);
PREPARE active_number_index_stmt FROM @active_number_index_sql;
EXECUTE active_number_index_stmt;
DEALLOCATE PREPARE active_number_index_stmt;

SET @legacy_number_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE()
    AND table_name='student_enrollments'
    AND index_name='uq_student_enrollments_class_number'
);
SET @legacy_number_index_sql = IF(
  @legacy_number_index_exists>0,
  'ALTER TABLE student_enrollments DROP INDEX uq_student_enrollments_class_number',
  'SELECT 1'
);
PREPARE legacy_number_index_stmt FROM @legacy_number_index_sql;
EXECUTE legacy_number_index_stmt;
DEALLOCATE PREPARE legacy_number_index_stmt;
