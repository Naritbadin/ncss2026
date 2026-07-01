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

CALL add_column_if_missing('teachers', 'nickname', 'VARCHAR(80) NULL');
CALL add_column_if_missing('teachers', 'birth_date', 'DATE NULL');
CALL add_column_if_missing('teachers', 'gender', 'ENUM(''M'',''F'',''X'') NULL');
CALL add_column_if_missing('teachers', 'nationality_id', 'INT NULL');
CALL add_column_if_missing('teachers', 'ethnicity_id', 'INT NULL');
CALL add_column_if_missing('teachers', 'religion_id', 'INT NULL');
CALL add_column_if_missing('teachers', 'blood_type', 'VARCHAR(5) NULL');
CALL add_column_if_missing('teachers', 'position_number', 'VARCHAR(50) NULL');
CALL add_column_if_missing('teachers', 'personnel_type', 'VARCHAR(80) NULL');
CALL add_column_if_missing('teachers', 'academic_standing', 'VARCHAR(120) NULL');
CALL add_column_if_missing('teachers', 'appointed_date', 'DATE NULL');
CALL add_column_if_missing('teachers', 'school_start_date', 'DATE NULL');
CALL add_column_if_missing('teachers', 'current_position_appointed_date', 'DATE NULL');
CALL add_column_if_missing('teachers', 'salary', 'DECIMAL(10,2) NULL');
CALL add_column_if_missing('teachers', 'teacher_license_expires_on', 'DATE NULL');
CALL add_column_if_missing('teachers', 'education_level', 'VARCHAR(120) NULL');
CALL add_column_if_missing('teachers', 'highest_qualification', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'major', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'minor', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'institution_name', 'VARCHAR(200) NULL');
CALL add_column_if_missing('teachers', 'education_graduation_date', 'DATE NULL');
CALL add_column_if_missing('teachers', 'current_address', 'TEXT NULL');
CALL add_column_if_missing('teachers', 'house_no', 'VARCHAR(50) NULL');
CALL add_column_if_missing('teachers', 'facebook_account', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'marital_status', 'VARCHAR(80) NULL');
CALL add_column_if_missing('teachers', 'spouse_name', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'spouse_occupation', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'child_count', 'TINYINT UNSIGNED NULL');
CALL add_column_if_missing('teachers', 'father_name', 'VARCHAR(150) NULL');
CALL add_column_if_missing('teachers', 'mother_name', 'VARCHAR(150) NULL');

DROP PROCEDURE add_column_if_missing;
