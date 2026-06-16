SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS ref_prefixes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name_th VARCHAR(30) NOT NULL,
  name_en VARCHAR(30) NULL,
  gender ENUM('M', 'F', 'X') NULL,
  person_type ENUM('student', 'staff', 'all') NOT NULL DEFAULT 'all',
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_ref_prefixes_name_type (name_th, person_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_genders (
  code CHAR(1) PRIMARY KEY,
  name_th VARCHAR(30) NOT NULL,
  name_en VARCHAR(30) NULL,
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_blood_types (
  code VARCHAR(5) PRIMARY KEY,
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_student_statuses (
  code VARCHAR(40) PRIMARY KEY,
  name_th VARCHAR(80) NOT NULL,
  is_active_status BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ref_parent_relationships (
  code VARCHAR(40) PRIMARY KEY,
  name_th VARCHAR(80) NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_departments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NULL UNIQUE,
  name_th VARCHAR(150) NOT NULL,
  description VARCHAR(255) NULL,
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_departments_name (name_th)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_positions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NULL UNIQUE,
  name_th VARCHAR(150) NOT NULL,
  position_group ENUM('executive', 'teacher', 'support', 'temporary', 'other') NOT NULL DEFAULT 'teacher',
  sort_order SMALLINT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_positions_name (name_th)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teacher_department_memberships (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  teacher_id BIGINT NOT NULL,
  department_id BIGINT NOT NULL,
  role_name VARCHAR(100) NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  starts_on DATE NULL,
  ends_on DATE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_teacher_department_active (teacher_id, department_id, starts_on),
  INDEX idx_teacher_department_department (department_id),
  CONSTRAINT fk_teacher_department_teacher
    FOREIGN KEY (teacher_id) REFERENCES teachers(id),
  CONSTRAINT fk_teacher_department_department
    FOREIGN KEY (department_id) REFERENCES staff_departments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_emergency_contacts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  contact_name VARCHAR(150) NOT NULL,
  relationship VARCHAR(80) NULL,
  phone_number VARCHAR(20) NOT NULL,
  note VARCHAR(255) NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_student_emergency_contacts_student (student_id),
  CONSTRAINT fk_student_emergency_contacts_student
    FOREIGN KEY (student_id) REFERENCES students(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO ref_genders (code, name_th, name_en, sort_order) VALUES
  ('M', 'ชาย', 'Male', 1),
  ('F', 'หญิง', 'Female', 2),
  ('X', 'ไม่ระบุ', 'Unspecified', 99);

INSERT IGNORE INTO ref_blood_types (code, sort_order) VALUES
  ('A', 1),
  ('B', 2),
  ('AB', 3),
  ('O', 4),
  ('-', 99);

INSERT IGNORE INTO ref_prefixes (name_th, name_en, gender, person_type, sort_order) VALUES
  ('เด็กชาย', 'Master', 'M', 'student', 1),
  ('เด็กหญิง', 'Miss', 'F', 'student', 2),
  ('นาย', 'Mr.', 'M', 'all', 3),
  ('นาง', 'Mrs.', 'F', 'all', 4),
  ('นางสาว', 'Miss', 'F', 'all', 5),
  ('ว่าที่ร้อยตรี', NULL, 'M', 'staff', 20),
  ('ดร.', 'Dr.', NULL, 'staff', 30);

INSERT IGNORE INTO ref_student_statuses (code, name_th, is_active_status, sort_order) VALUES
  ('studying', 'กำลังศึกษา', TRUE, 1),
  ('graduated', 'สำเร็จการศึกษา', FALSE, 2),
  ('transferred', 'ย้ายสถานศึกษา', FALSE, 3),
  ('dropped_out', 'ออกกลางคัน', FALSE, 4),
  ('suspended', 'พักการเรียน', FALSE, 5);

INSERT IGNORE INTO ref_parent_relationships (code, name_th, sort_order) VALUES
  ('father', 'บิดา', 1),
  ('mother', 'มารดา', 2),
  ('guardian', 'ผู้ปกครอง', 3),
  ('relative', 'ญาติ', 4),
  ('other', 'อื่นๆ', 99);

INSERT IGNORE INTO staff_departments (code, name_th, sort_order) VALUES
  ('academic', 'ฝ่ายวิชาการ', 1),
  ('personnel', 'ฝ่ายบุคคล', 2),
  ('budget', 'ฝ่ายงบประมาณ', 3),
  ('general', 'ฝ่ายบริหารทั่วไป', 4),
  ('thai', 'กลุ่มสาระการเรียนรู้ภาษาไทย', 10),
  ('math', 'กลุ่มสาระการเรียนรู้คณิตศาสตร์', 11),
  ('science', 'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี', 12),
  ('social', 'กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม', 13),
  ('health', 'กลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา', 14),
  ('arts', 'กลุ่มสาระการเรียนรู้ศิลปะ', 15),
  ('career', 'กลุ่มสาระการเรียนรู้การงานอาชีพ', 16),
  ('foreign', 'กลุ่มสาระการเรียนรู้ภาษาต่างประเทศ', 17),
  ('support', 'เจ้าหน้าที่สนับสนุน', 30);

INSERT IGNORE INTO staff_positions (code, name_th, position_group, sort_order) VALUES
  ('director', 'ผู้อำนวยการสถานศึกษา', 'executive', 1),
  ('deputy_director', 'รองผู้อำนวยการสถานศึกษา', 'executive', 2),
  ('teacher', 'ครู', 'teacher', 10),
  ('senior_teacher', 'ครูชำนาญการ', 'teacher', 11),
  ('expert_teacher', 'ครูชำนาญการพิเศษ', 'teacher', 12),
  ('assistant_teacher', 'ครูผู้ช่วย', 'teacher', 13),
  ('admin_staff', 'เจ้าหน้าที่ธุรการ', 'support', 30),
  ('temporary_staff', 'ลูกจ้างชั่วคราว', 'temporary', 40);
