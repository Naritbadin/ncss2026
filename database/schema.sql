SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  prefix VARCHAR(20) NULL,
  firstname VARCHAR(100) NOT NULL,
  lastname VARCHAR(100) NOT NULL,
  role ENUM('admin', 'teacher', 'executive') DEFAULT 'teacher',
  session_version INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  identifier_hash CHAR(64) NOT NULL,
  attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_login_attempts_identifier_time (identifier_hash, attempted_at),
  INDEX idx_login_attempts_time (attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL,
  description VARCHAR(255) NULL,
  updated_by_user_id BIGINT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_system_settings_user FOREIGN KEY (updated_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_calendar (
  calendar_date DATE PRIMARY KEY,
  day_type ENUM('school_day', 'holiday') NOT NULL DEFAULT 'school_day',
  title VARCHAR(150) NULL,
  created_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_school_calendar_user FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_calendar_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_date DATE NOT NULL,
  end_date DATE NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  location VARCHAR(180) NULL,
  event_type ENUM('activity', 'work', 'meeting', 'other') NOT NULL DEFAULT 'activity',
  created_by_user_id BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_calendar_events_date (event_date, end_date),
  CONSTRAINT fk_calendar_events_user
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS students (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_code VARCHAR(15) UNIQUE NOT NULL COMMENT 'เลขประจำตัวนักเรียน',
  citizen_id CHAR(13) UNIQUE NULL COMMENT 'เลขบัตรประชาชน',
  prefix VARCHAR(20) NOT NULL,
  firstname VARCHAR(100) NOT NULL,
  lastname VARCHAR(100) NOT NULL,
  class_level VARCHAR(10) NOT NULL COMMENT 'เช่น ม.1, ม.2',
  room INT NOT NULL COMMENT 'ห้องเรียน เช่น 1, 2',
  advisor_id BIGINT NOT NULL COMMENT 'รหัสครูที่ปรึกษา FK -> users.id',
  status ENUM('กำลังศึกษา', 'จำหน่าย', 'จบการศึกษา') DEFAULT 'กำลังศึกษา',
  CONSTRAINT fk_students_advisor
    FOREIGN KEY (advisor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teacher_attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  attendance_date DATE NOT NULL,
  teacher_id BIGINT NOT NULL COMMENT 'FK -> users.id',
  time_in TIME NULL,
  time_out TIME NULL,
  status ENUM('มาปฏิบัติงาน', 'สาย', 'ลากิจ', 'ลาป่วย', 'ไปราชการ', 'ขาด') DEFAULT 'มาปฏิบัติงาน',
  is_verified BOOLEAN DEFAULT FALSE COMMENT 'ธุรการตรวจสอบแล้วหรือยัง',
  verified_by_admin_id BIGINT NULL COMMENT 'รหัสธุรการที่กดยืนยัน FK -> users.id',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_teacher_attendance_day (teacher_id, attendance_date),
  CONSTRAINT fk_teacher_attendance_teacher
    FOREIGN KEY (teacher_id) REFERENCES users(id),
  CONSTRAINT fk_teacher_attendance_admin
    FOREIGN KEY (verified_by_admin_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  attendance_date DATE NOT NULL,
  student_id BIGINT NOT NULL COMMENT 'FK -> students.id',
  status ENUM('มาเรียน', 'สาย', 'ลาป่วย', 'ลากิจ', 'ขาด') DEFAULT 'มาเรียน',
  recorded_by_teacher_id BIGINT NOT NULL COMMENT 'ครูที่ทำการบันทึก FK -> users.id',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_attendance_day (student_id, attendance_date),
  CONSTRAINT fk_student_attendance_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_attendance_teacher
    FOREIGN KEY (recorded_by_teacher_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
