SET NAMES utf8mb4;
SET time_zone = '+07:00';

DROP PROCEDURE IF EXISTS add_column_if_missing;

DELIMITER $$

CREATE PROCEDURE add_column_if_missing(
  IN p_table_name VARCHAR(64),
  IN p_column_name VARCHAR(64),
  IN p_column_definition TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = p_table_name
      AND column_name = p_column_name
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', p_table_name, '` ADD COLUMN `', p_column_name, '` ', p_column_definition);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

CALL add_column_if_missing('students', 'nickname', 'VARCHAR(80) NULL');
CALL add_column_if_missing('students', 'email', 'VARCHAR(120) NULL');
CALL add_column_if_missing('students', 'talent', 'VARCHAR(255) NULL');
CALL add_column_if_missing('students', 'older_brother_count', 'TINYINT UNSIGNED NULL');
CALL add_column_if_missing('students', 'younger_brother_count', 'TINYINT UNSIGNED NULL');
CALL add_column_if_missing('students', 'older_sister_count', 'TINYINT UNSIGNED NULL');
CALL add_column_if_missing('students', 'younger_sister_count', 'TINYINT UNSIGNED NULL');
CALL add_column_if_missing('students', 'siblings_studying_count', 'TINYINT UNSIGNED NULL');
CALL add_column_if_missing('students', 'family_monthly_income', 'DECIMAL(10,2) NULL');
CALL add_column_if_missing('students', 'parents_marital_status', 'VARCHAR(80) NULL');

CALL add_column_if_missing('student_addresses', 'house_registration_code', 'VARCHAR(50) NULL');
CALL add_column_if_missing('student_addresses', 'phone_number', 'VARCHAR(20) NULL');
CALL add_column_if_missing('student_addresses', 'travel_time_minutes', 'SMALLINT UNSIGNED NULL');
CALL add_column_if_missing('student_addresses', 'travel_cost_baht', 'DECIMAL(10,2) NULL');

DROP PROCEDURE add_column_if_missing;
