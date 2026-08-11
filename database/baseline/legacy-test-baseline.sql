SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  prefix VARCHAR(20) NULL,
  firstname VARCHAR(100) NOT NULL,
  lastname VARCHAR(100) NOT NULL,
  role ENUM('admin', 'teacher', 'executive') DEFAULT 'teacher',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE students (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_code VARCHAR(15) UNIQUE NOT NULL,
  citizen_id CHAR(13) UNIQUE NULL,
  prefix VARCHAR(20) NOT NULL,
  firstname VARCHAR(100) NOT NULL,
  lastname VARCHAR(100) NOT NULL,
  class_level VARCHAR(10) NOT NULL,
  room INT NOT NULL,
  advisor_id BIGINT NOT NULL,
  status ENUM('กำลังศึกษา', 'จำหน่าย', 'จบการศึกษา') DEFAULT 'กำลังศึกษา',
  CONSTRAINT fk_students_advisor
    FOREIGN KEY (advisor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE teacher_attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  attendance_date DATE NOT NULL,
  teacher_id BIGINT NOT NULL,
  time_in TIME NULL,
  time_out TIME NULL,
  status ENUM('มาปฏิบัติงาน', 'สาย', 'ลากิจ', 'ลาป่วย', 'ไปราชการ', 'ขาด') DEFAULT 'มาปฏิบัติงาน',
  is_verified BOOLEAN DEFAULT FALSE,
  verified_by_admin_id BIGINT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_teacher_attendance_day (teacher_id, attendance_date),
  CONSTRAINT fk_teacher_attendance_teacher
    FOREIGN KEY (teacher_id) REFERENCES users(id),
  CONSTRAINT fk_teacher_attendance_admin
    FOREIGN KEY (verified_by_admin_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE student_attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  attendance_date DATE NOT NULL,
  student_id BIGINT NOT NULL,
  status ENUM('มาเรียน', 'สาย', 'ลาป่วย', 'ลากิจ', 'ขาด') DEFAULT 'มาเรียน',
  recorded_by_teacher_id BIGINT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_attendance_day (student_id, attendance_date),
  CONSTRAINT fk_student_attendance_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_attendance_teacher
    FOREIGN KEY (recorded_by_teacher_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
