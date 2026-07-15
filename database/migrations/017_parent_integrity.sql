SET NAMES utf8mb4;
SET time_zone = '+07:00';

DROP TEMPORARY TABLE IF EXISTS parent_merge_map;
CREATE TEMPORARY TABLE parent_merge_map (
  old_id BIGINT PRIMARY KEY,
  canonical_id BIGINT NOT NULL,
  INDEX idx_parent_merge_canonical (canonical_id)
) ENGINE=InnoDB;

INSERT INTO parent_merge_map(old_id,canonical_id)
SELECT p.id,
       CASE
         WHEN p.citizen_id IS NULL AND p.phone_number IS NOT NULL AND p.phone_number<>''
           THEN (
             SELECT MIN(p2.id)
             FROM parents p2
             WHERE p2.citizen_id IS NULL
               AND p2.firstname=p.firstname
               AND p2.lastname=p.lastname
               AND p2.phone_number=p.phone_number
           )
         ELSE p.id
       END
FROM parents p;

DROP TEMPORARY TABLE IF EXISTS student_parent_mappings_clean;
CREATE TEMPORARY TABLE student_parent_mappings_clean (
  student_id BIGINT NOT NULL,
  parent_id BIGINT NOT NULL,
  relationship_type ENUM('บิดา','มารดา','ผู้ปกครอง') NOT NULL,
  is_primary_custodian TINYINT(1) NOT NULL DEFAULT 0,
  relationship_code VARCHAR(40) NOT NULL,
  PRIMARY KEY (student_id,relationship_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO student_parent_mappings_clean
  (student_id,parent_id,relationship_type,is_primary_custodian,relationship_code)
SELECT spm.student_id,
       MIN(pmm.canonical_id),
       spm.relationship_type,
       MAX(spm.is_primary_custodian),
       CASE spm.relationship_type
         WHEN 'บิดา' THEN 'father'
         WHEN 'มารดา' THEN 'mother'
         ELSE 'guardian'
       END
FROM student_parent_mappings spm
INNER JOIN parent_merge_map pmm ON pmm.old_id=spm.parent_id
GROUP BY spm.student_id,spm.relationship_type;

START TRANSACTION;
DELETE FROM student_parent_mappings;
INSERT INTO student_parent_mappings
  (student_id,parent_id,relationship_type,is_primary_custodian,relationship_code)
SELECT student_id,parent_id,relationship_type,is_primary_custodian,relationship_code
FROM student_parent_mappings_clean;

DELETE p
FROM parents p
LEFT JOIN student_parent_mappings spm ON spm.parent_id=p.id
WHERE spm.parent_id IS NULL;
COMMIT;

SET @parent_identity_column_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema=DATABASE()
    AND table_name='parents'
    AND column_name='contact_identity_key'
);
SET @parent_identity_column_sql = IF(
  @parent_identity_column_exists=0,
  'ALTER TABLE parents ADD COLUMN contact_identity_key VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN citizen_id IS NULL AND phone_number IS NOT NULL AND phone_number<>'''' THEN CONCAT(firstname,''|'',lastname,''|'',phone_number) ELSE NULL END) STORED',
  'SELECT 1'
);
PREPARE parent_identity_column_stmt FROM @parent_identity_column_sql;
EXECUTE parent_identity_column_stmt;
DEALLOCATE PREPARE parent_identity_column_stmt;

SET @parent_identity_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE()
    AND table_name='parents'
    AND index_name='uq_parents_contact_identity'
);
SET @parent_identity_index_sql = IF(
  @parent_identity_index_exists=0,
  'ALTER TABLE parents ADD UNIQUE KEY uq_parents_contact_identity (contact_identity_key)',
  'SELECT 1'
);
PREPARE parent_identity_index_stmt FROM @parent_identity_index_sql;
EXECUTE parent_identity_index_stmt;
DEALLOCATE PREPARE parent_identity_index_stmt;

SET @relationship_type_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE()
    AND table_name='student_parent_mappings'
    AND index_name='uq_student_parent_relationship_type'
);
SET @relationship_type_index_sql = IF(
  @relationship_type_index_exists=0,
  'ALTER TABLE student_parent_mappings ADD UNIQUE KEY uq_student_parent_relationship_type (student_id,relationship_type)',
  'SELECT 1'
);
PREPARE relationship_type_index_stmt FROM @relationship_type_index_sql;
EXECUTE relationship_type_index_stmt;
DEALLOCATE PREPARE relationship_type_index_stmt;

SET @relationship_code_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE()
    AND table_name='student_parent_mappings'
    AND index_name='uq_student_parent_relationship_code'
);
SET @relationship_code_index_sql = IF(
  @relationship_code_index_exists=0,
  'ALTER TABLE student_parent_mappings ADD UNIQUE KEY uq_student_parent_relationship_code (student_id,relationship_code)',
  'SELECT 1'
);
PREPARE relationship_code_index_stmt FROM @relationship_code_index_sql;
EXECUTE relationship_code_index_stmt;
DEALLOCATE PREPARE relationship_code_index_stmt;

DROP TEMPORARY TABLE IF EXISTS student_parent_mappings_clean;
DROP TEMPORARY TABLE IF EXISTS parent_merge_map;
