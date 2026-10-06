SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE classroom_advisors
  MODIFY COLUMN is_primary TINYINT(1) NOT NULL DEFAULT 1;

SET @advisor_primary_column_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema=DATABASE()
    AND table_name='classroom_advisors'
    AND column_name='primary_classroom_id'
);
SET @advisor_primary_column_sql = IF(
  @advisor_primary_column_exists=0,
  'ALTER TABLE classroom_advisors ADD COLUMN primary_classroom_id BIGINT GENERATED ALWAYS AS (CASE WHEN is_primary=1 THEN classroom_id ELSE NULL END) STORED',
  'SELECT 1'
);
PREPARE advisor_primary_column_stmt FROM @advisor_primary_column_sql;
EXECUTE advisor_primary_column_stmt;
DEALLOCATE PREPARE advisor_primary_column_stmt;

SET @advisor_primary_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE()
    AND table_name='classroom_advisors'
    AND index_name='uq_classroom_advisors_one_primary'
);
SET @advisor_primary_index_sql = IF(
  @advisor_primary_index_exists=0,
  'ALTER TABLE classroom_advisors ADD UNIQUE KEY uq_classroom_advisors_one_primary (primary_classroom_id)',
  'SELECT 1'
);
PREPARE advisor_primary_index_stmt FROM @advisor_primary_index_sql;
EXECUTE advisor_primary_index_stmt;
DEALLOCATE PREPARE advisor_primary_index_stmt;

SET @advisor_primary_check_exists = (
  SELECT COUNT(*) FROM information_schema.table_constraints
  WHERE constraint_schema=DATABASE()
    AND table_name='classroom_advisors'
    AND constraint_name='chk_classroom_advisors_primary'
);
SET @advisor_primary_check_sql = IF(
  @advisor_primary_check_exists=0,
  'ALTER TABLE classroom_advisors ADD CONSTRAINT chk_classroom_advisors_primary CHECK (is_primary IN (0,1))',
  'SELECT 1'
);
PREPARE advisor_primary_check_stmt FROM @advisor_primary_check_sql;
EXECUTE advisor_primary_check_stmt;
DEALLOCATE PREPARE advisor_primary_check_stmt;
