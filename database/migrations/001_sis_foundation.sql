SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS ref_provinces (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_th VARCHAR(100) NOT NULL,
  name_en VARCHAR(100) NULL,
  UNIQUE KEY uq_ref_provinces_name_th (name_th)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_districts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  province_id INT NOT NULL,
  name_th VARCHAR(100) NOT NULL,
  name_en VARCHAR(100) NULL,
  UNIQUE KEY uq_ref_districts_province_name (province_id, name_th),
  CONSTRAINT fk_ref_districts_province
    FOREIGN KEY (province_id) REFERENCES ref_provinces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_subdistricts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  district_id INT NOT NULL,
  name_th VARCHAR(100) NOT NULL,
  name_en VARCHAR(100) NULL,
  zipcode VARCHAR(10) NULL,
  UNIQUE KEY uq_ref_subdistricts_district_name (district_id, name_th),
  CONSTRAINT fk_ref_subdistricts_district
    FOREIGN KEY (district_id) REFERENCES ref_districts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_nationalities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_th VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_ethnicities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_th VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_religions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_th VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_disabilities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_th VARCHAR(150) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schools (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  school_code VARCHAR(20) NULL UNIQUE,
  name_th VARCHAR(200) NOT NULL,
  name_en VARCHAR(200) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS academic_years (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  buddhist_year SMALLINT NOT NULL UNIQUE,
  name VARCHAR(20) NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  is_active BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS terms (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  academic_year_id BIGINT NOT NULL,
  term_no TINYINT NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  is_active BOOLEAN DEFAULT FALSE,
  UNIQUE KEY uq_terms_year_term (academic_year_id, term_no),
  CONSTRAINT fk_terms_academic_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teachers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL UNIQUE,
  employee_code VARCHAR(30) NULL UNIQUE,
  citizen_id CHAR(13) NULL UNIQUE,
  prefix VARCHAR(20) NULL,
  firstname VARCHAR(100) NOT NULL,
  lastname VARCHAR(100) NOT NULL,
  position_name VARCHAR(100) NULL,
  phone_number VARCHAR(20) NULL,
  employment_status ENUM('ปฏิบัติงาน', 'ย้าย', 'ลาออก', 'เกษียณ') DEFAULT 'ปฏิบัติงาน',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  CONSTRAINT fk_teachers_user
    FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS classrooms (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  academic_year_id BIGINT NOT NULL,
  class_level VARCHAR(10) NOT NULL,
  room INT NOT NULL,
  name VARCHAR(30) NOT NULL,
  UNIQUE KEY uq_classrooms_year_level_room (academic_year_id, class_level, room),
  CONSTRAINT fk_classrooms_academic_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS classroom_advisors (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  classroom_id BIGINT NOT NULL,
  teacher_user_id BIGINT NOT NULL,
  is_primary BOOLEAN DEFAULT TRUE,
  UNIQUE KEY uq_classroom_teacher (classroom_id, teacher_user_id),
  CONSTRAINT fk_classroom_advisors_classroom
    FOREIGN KEY (classroom_id) REFERENCES classrooms(id),
  CONSTRAINT fk_classroom_advisors_teacher_user
    FOREIGN KEY (teacher_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_enrollments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  academic_year_id BIGINT NOT NULL,
  classroom_id BIGINT NOT NULL,
  student_number INT NULL,
  status ENUM('กำลังศึกษา', 'ย้ายออก', 'ออกกลางคัน', 'สำเร็จการศึกษา') DEFAULT 'กำลังศึกษา',
  enrolled_at DATE NULL,
  exited_at DATE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_enrollments_year_student (academic_year_id, student_id),
  UNIQUE KEY uq_student_enrollments_class_number (classroom_id, student_number),
  CONSTRAINT fk_student_enrollments_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_enrollments_academic_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_student_enrollments_classroom
    FOREIGN KEY (classroom_id) REFERENCES classrooms(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS parents (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  citizen_id CHAR(13) NULL UNIQUE,
  prefix VARCHAR(20) NULL,
  firstname VARCHAR(100) NOT NULL,
  lastname VARCHAR(100) NOT NULL,
  occupation VARCHAR(100) NULL,
  monthly_income DECIMAL(10,2) NULL,
  phone_number VARCHAR(20) NULL,
  is_alive BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_parent_mappings (
  student_id BIGINT NOT NULL,
  parent_id BIGINT NOT NULL,
  relationship_type ENUM('บิดา', 'มารดา', 'ผู้ปกครอง') NOT NULL,
  is_primary_custodian BOOLEAN DEFAULT FALSE,
  PRIMARY KEY (student_id, parent_id, relationship_type),
  CONSTRAINT fk_student_parent_mappings_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_parent_mappings_parent
    FOREIGN KEY (parent_id) REFERENCES parents(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_addresses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  address_type ENUM('ตามทะเบียนบ้าน', 'ปัจจุบัน') NOT NULL,
  house_no VARCHAR(30) NULL,
  moo VARCHAR(10) NULL,
  soi VARCHAR(100) NULL,
  road VARCHAR(100) NULL,
  subdistrict_id INT NULL,
  district_id INT NULL,
  province_id INT NULL,
  zipcode VARCHAR(10) NULL,
  distance_to_school_km DECIMAL(5,2) NULL,
  travel_method VARCHAR(50) NULL,
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  UNIQUE KEY uq_student_addresses_type (student_id, address_type),
  CONSTRAINT fk_student_addresses_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_addresses_subdistrict
    FOREIGN KEY (subdistrict_id) REFERENCES ref_subdistricts(id),
  CONSTRAINT fk_student_addresses_district
    FOREIGN KEY (district_id) REFERENCES ref_districts(id),
  CONSTRAINT fk_student_addresses_province
    FOREIGN KEY (province_id) REFERENCES ref_provinces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_health_records (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  academic_year_id BIGINT NOT NULL,
  term_id BIGINT NOT NULL,
  weight_kg DECIMAL(5,2) NULL,
  height_cm DECIMAL(5,2) NULL,
  recorded_at DATE DEFAULT (CURRENT_DATE),
  UNIQUE KEY uq_student_health_term (student_id, term_id),
  CONSTRAINT fk_student_health_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_health_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_student_health_term
    FOREIGN KEY (term_id) REFERENCES terms(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_attendance_sessions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  attendance_date DATE NOT NULL,
  academic_year_id BIGINT NOT NULL,
  term_id BIGINT NOT NULL,
  classroom_id BIGINT NOT NULL,
  homeroom_teacher_id BIGINT NOT NULL,
  status ENUM('draft', 'submitted', 'locked') DEFAULT 'submitted',
  submitted_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_attendance_sessions_class_day (classroom_id, attendance_date),
  CONSTRAINT fk_student_attendance_sessions_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_student_attendance_sessions_term
    FOREIGN KEY (term_id) REFERENCES terms(id),
  CONSTRAINT fk_student_attendance_sessions_classroom
    FOREIGN KEY (classroom_id) REFERENCES classrooms(id),
  CONSTRAINT fk_student_attendance_sessions_teacher_user
    FOREIGN KEY (homeroom_teacher_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_attendance_records (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT NOT NULL,
  student_id BIGINT NOT NULL,
  status ENUM('มาเรียน', 'สาย', 'ลาป่วย', 'ลากิจ', 'ขาด') DEFAULT 'มาเรียน',
  note VARCHAR(255) NULL,
  recorded_by_teacher_id BIGINT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_attendance_records_session_student (session_id, student_id),
  CONSTRAINT fk_student_attendance_records_session
    FOREIGN KEY (session_id) REFERENCES student_attendance_sessions(id),
  CONSTRAINT fk_student_attendance_records_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_attendance_records_teacher_user
    FOREIGN KEY (recorded_by_teacher_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT NULL,
  actor_student_account_id BIGINT NULL,
  action VARCHAR(80) NOT NULL,
  entity_table VARCHAR(80) NOT NULL,
  entity_id BIGINT NULL,
  old_values JSON NULL,
  new_values JSON NULL,
  reason VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_logs_entity (entity_table, entity_id),
  INDEX idx_audit_logs_actor (actor_user_id),
  INDEX idx_audit_logs_student_actor (actor_student_account_id),
  CONSTRAINT fk_audit_logs_actor
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO ref_religions (id, name_th) VALUES
  (1, 'พุทธ'),
  (2, 'อิสลาม'),
  (3, 'คริสต์'),
  (4, 'อื่นๆ');

INSERT IGNORE INTO ref_nationalities (id, name_th) VALUES
  (1, 'ไทย'),
  (2, 'อื่นๆ');

INSERT IGNORE INTO ref_ethnicities (id, name_th) VALUES
  (1, 'ไทย'),
  (2, 'อื่นๆ');

INSERT IGNORE INTO schools (id, school_code, name_th, name_en)
VALUES (1, NULL, 'โรงเรียนนาจานศึกษา', 'Nachansuksa School');

INSERT IGNORE INTO academic_years (id, buddhist_year, name, starts_on, ends_on, is_active)
VALUES (1, 2569, '2569', '2026-05-01', '2027-04-30', TRUE);

INSERT IGNORE INTO terms (id, academic_year_id, term_no, starts_on, ends_on, is_active)
VALUES
  (1, 1, 1, '2026-05-01', '2026-10-31', TRUE),
  (2, 1, 2, '2026-11-01', '2027-04-30', FALSE);
