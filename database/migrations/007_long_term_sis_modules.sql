SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS student_status_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  academic_year_id BIGINT NULL,
  old_status_code VARCHAR(40) NULL,
  new_status_code VARCHAR(40) NOT NULL,
  changed_on DATE NOT NULL,
  reason VARCHAR(255) NULL,
  actor_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_student_status_history_student (student_id, changed_on),
  INDEX idx_student_status_history_year_status (academic_year_id, new_status_code),
  CONSTRAINT fk_student_status_history_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_status_history_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_student_status_history_actor
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_employment_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  teacher_id BIGINT NOT NULL,
  old_status VARCHAR(40) NULL,
  new_status VARCHAR(40) NOT NULL,
  position_id BIGINT NULL,
  department_id BIGINT NULL,
  effective_on DATE NOT NULL,
  reason VARCHAR(255) NULL,
  actor_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_staff_employment_history_teacher (teacher_id, effective_on),
  INDEX idx_staff_employment_history_status (new_status, effective_on),
  CONSTRAINT fk_staff_employment_history_teacher
    FOREIGN KEY (teacher_id) REFERENCES teachers(id),
  CONSTRAINT fk_staff_employment_history_position
    FOREIGN KEY (position_id) REFERENCES staff_positions(id),
  CONSTRAINT fk_staff_employment_history_department
    FOREIGN KEY (department_id) REFERENCES staff_departments(id),
  CONSTRAINT fk_staff_employment_history_actor
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_documents (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  document_type VARCHAR(80) NOT NULL,
  title VARCHAR(180) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  issued_on DATE NULL,
  expires_on DATE NULL,
  uploaded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  INDEX idx_student_documents_student (student_id, deleted_at),
  INDEX idx_student_documents_type (document_type, expires_on),
  CONSTRAINT fk_student_documents_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_documents_uploader
    FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_documents (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  teacher_id BIGINT NOT NULL,
  document_type VARCHAR(80) NOT NULL,
  title VARCHAR(180) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  issued_on DATE NULL,
  expires_on DATE NULL,
  uploaded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  INDEX idx_staff_documents_teacher (teacher_id, deleted_at),
  INDEX idx_staff_documents_type (document_type, expires_on),
  CONSTRAINT fk_staff_documents_teacher
    FOREIGN KEY (teacher_id) REFERENCES teachers(id),
  CONSTRAINT fk_staff_documents_uploader
    FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS home_visit_records (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  academic_year_id BIGINT NOT NULL,
  visit_date DATE NOT NULL,
  visitor_user_id BIGINT NOT NULL,
  living_condition VARCHAR(120) NULL,
  family_note TEXT NULL,
  risk_level ENUM('none', 'low', 'medium', 'high') NOT NULL DEFAULT 'none',
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_home_visit_student_year (student_id, academic_year_id),
  INDEX idx_home_visit_year_risk (academic_year_id, risk_level),
  CONSTRAINT fk_home_visit_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_home_visit_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_home_visit_visitor
    FOREIGN KEY (visitor_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_support_cases (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  academic_year_id BIGINT NOT NULL,
  case_type VARCHAR(80) NOT NULL,
  priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
  status ENUM('open', 'in_progress', 'resolved', 'closed') NOT NULL DEFAULT 'open',
  title VARCHAR(180) NOT NULL,
  detail TEXT NULL,
  assigned_to_user_id BIGINT NULL,
  opened_by_user_id BIGINT NULL,
  opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  INDEX idx_student_support_cases_student (student_id, status),
  INDEX idx_student_support_cases_year_priority (academic_year_id, priority, status),
  CONSTRAINT fk_student_support_cases_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_student_support_cases_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_student_support_cases_assignee
    FOREIGN KEY (assigned_to_user_id) REFERENCES users(id),
  CONSTRAINT fk_student_support_cases_opener
    FOREIGN KEY (opened_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
