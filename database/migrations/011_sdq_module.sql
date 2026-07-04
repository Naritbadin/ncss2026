SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS student_accounts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  username VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  session_version INT UNSIGNED NOT NULL DEFAULT 0,
  force_password_change BOOLEAN NOT NULL DEFAULT TRUE,
  locked_at TIMESTAMP NULL DEFAULT NULL,
  last_login_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_accounts_student (student_id),
  UNIQUE KEY uq_student_accounts_username (username),
  KEY idx_student_accounts_locked (locked_at),
  CONSTRAINT fk_student_accounts_student
    FOREIGN KEY (student_id) REFERENCES students(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sdq_rounds (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  academic_year_id BIGINT NOT NULL,
  term_id BIGINT NULL,
  name VARCHAR(120) NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  status ENUM('draft','open','closed','archived') NOT NULL DEFAULT 'draft',
  created_by_user_id BIGINT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sdq_rounds_name (name),
  KEY idx_sdq_rounds_status_dates (status, starts_on, ends_on),
  KEY idx_sdq_rounds_year_term (academic_year_id, term_id),
  CONSTRAINT fk_sdq_rounds_academic_year
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  CONSTRAINT fk_sdq_rounds_term
    FOREIGN KEY (term_id) REFERENCES terms(id),
  CONSTRAINT fk_sdq_rounds_creator
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sdq_questions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  question_no SMALLINT NOT NULL,
  section ENUM('sdq','impact') NOT NULL,
  domain ENUM('emotional','conduct','hyperactivity','peer','prosocial','impact') NOT NULL,
  prompt_th VARCHAR(500) NOT NULL,
  is_reverse_scored BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sdq_questions_question_no (question_no),
  KEY idx_sdq_questions_section_domain (section, domain, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sdq_assessments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  round_id BIGINT NOT NULL,
  student_id BIGINT NOT NULL,
  evaluator_role ENUM('student','parent','teacher') NOT NULL,
  evaluator_user_id BIGINT NULL,
  evaluator_name VARCHAR(150) NULL,
  evaluator_relation VARCHAR(80) NULL,
  status ENUM('draft','submitted','voided') NOT NULL DEFAULT 'draft',
  submitted_key VARCHAR(20) GENERATED ALWAYS AS (
    CASE WHEN status = 'submitted' THEN evaluator_role ELSE NULL END
  ) STORED,
  emotional_score TINYINT UNSIGNED NULL,
  conduct_score TINYINT UNSIGNED NULL,
  hyperactivity_score TINYINT UNSIGNED NULL,
  peer_score TINYINT UNSIGNED NULL,
  prosocial_score TINYINT UNSIGNED NULL,
  total_difficulties_score TINYINT UNSIGNED NULL,
  impact_score TINYINT UNSIGNED NULL,
  emotional_result VARCHAR(40) NULL,
  conduct_result VARCHAR(40) NULL,
  hyperactivity_result VARCHAR(40) NULL,
  peer_result VARCHAR(40) NULL,
  prosocial_result VARCHAR(40) NULL,
  total_difficulties_result VARCHAR(40) NULL,
  impact_result VARCHAR(40) NULL,
  submitted_at TIMESTAMP NULL DEFAULT NULL,
  voided_at TIMESTAMP NULL DEFAULT NULL,
  voided_by_user_id BIGINT NULL,
  void_reason VARCHAR(255) NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sdq_assessments_submitted_role (round_id, student_id, submitted_key),
  KEY idx_sdq_assessments_student_round (student_id, round_id),
  KEY idx_sdq_assessments_round_role_status (round_id, evaluator_role, status),
  KEY idx_sdq_assessments_evaluator_user (evaluator_user_id),
  CONSTRAINT fk_sdq_assessments_round
    FOREIGN KEY (round_id) REFERENCES sdq_rounds(id),
  CONSTRAINT fk_sdq_assessments_student
    FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_sdq_assessments_evaluator_user
    FOREIGN KEY (evaluator_user_id) REFERENCES users(id),
  CONSTRAINT fk_sdq_assessments_voided_by
    FOREIGN KEY (voided_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sdq_answers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  assessment_id BIGINT NOT NULL,
  question_no SMALLINT NOT NULL,
  answer_value TINYINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sdq_answers_assessment_question (assessment_id, question_no),
  KEY idx_sdq_answers_question (question_no),
  CONSTRAINT fk_sdq_answers_assessment
    FOREIGN KEY (assessment_id) REFERENCES sdq_assessments(id) ON DELETE CASCADE,
  CONSTRAINT chk_sdq_answers_value CHECK (answer_value BETWEEN 0 AND 3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO sdq_questions (question_no, section, domain, prompt_th, is_reverse_scored)
VALUES
  (1, 'sdq', 'emotional', 'มักจะมีอาการปวดศีรษะ ปวดท้อง หรือไม่สบาย', FALSE),
  (2, 'sdq', 'emotional', 'กังวลใจหลายเรื่อง ดูเหมือนกังวลเสมอ', FALSE),
  (3, 'sdq', 'emotional', 'ไม่มีความสุข ท้อแท้ ร้องไห้บ่อย', FALSE),
  (4, 'sdq', 'emotional', 'วิตกกังวลหรือติดแจเมื่ออยู่ในสถานการณ์ใหม่ เสียความมั่นใจง่าย', FALSE),
  (5, 'sdq', 'emotional', 'มีความกลัวหลายเรื่อง หวาดกลัวง่าย', FALSE),
  (6, 'sdq', 'conduct', 'แผลงฤทธิ์บ่อย หรืออารมณ์ร้อน', FALSE),
  (7, 'sdq', 'conduct', 'โดยปกติแล้ว เชื่อฟัง ทำตามที่ผู้ใหญ่บอก', TRUE),
  (8, 'sdq', 'conduct', 'มีเรื่องต่อสู้หรือรังแกเด็กอื่นบ่อยๆ', FALSE),
  (9, 'sdq', 'conduct', 'พูดปดหรือขี้โกงบ่อยๆ', FALSE),
  (10, 'sdq', 'conduct', 'ขโมยของที่บ้าน ที่โรงเรียน หรือที่อื่น', FALSE),
  (11, 'sdq', 'hyperactivity', 'อยู่ไม่สุข เคลื่อนไหวมาก ไม่สามารถอยู่นิ่งได้นาน', FALSE),
  (12, 'sdq', 'hyperactivity', 'หยุกหยิก หรือดิ้นไปดิ้นมาตลอดเวลา', FALSE),
  (13, 'sdq', 'hyperactivity', 'วอกแวกง่าย ไม่มีสมาธิ', FALSE),
  (14, 'sdq', 'hyperactivity', 'คิดก่อนทำ', TRUE),
  (15, 'sdq', 'hyperactivity', 'มีสมาธิในการติดตามทำงานจนเสร็จ', TRUE),
  (16, 'sdq', 'peer', 'ค่อนข้างอยู่โดดเดี่ยว มักเล่นตามลำพัง', FALSE),
  (17, 'sdq', 'peer', 'มีเพื่อนสนิทอย่างน้อยหนึ่งคน', TRUE),
  (18, 'sdq', 'peer', 'โดยทั่วไปเป็นที่ชอบพอของเด็กอื่น', TRUE),
  (19, 'sdq', 'peer', 'ถูกเด็กคนอื่นแกล้งหรือรังแก', FALSE),
  (20, 'sdq', 'peer', 'เข้ากับผู้ใหญ่ได้ดีกว่าเข้ากับเด็กอื่น', FALSE),
  (21, 'sdq', 'prosocial', 'ใส่ใจความรู้สึกของผู้อื่น', FALSE),
  (22, 'sdq', 'prosocial', 'เต็มใจแบ่งปันกับผู้อื่น (ขนม ของเล่น ดินสอ ฯลฯ)', FALSE),
  (23, 'sdq', 'prosocial', 'ช่วยเหลือถ้ามีใครบาดเจ็บ ไม่สบายใจ หรือเจ็บป่วย', FALSE),
  (24, 'sdq', 'prosocial', 'ใจดีกับเด็กที่อายุน้อยกว่า', FALSE),
  (25, 'sdq', 'prosocial', 'มักอาสาช่วยเหลือผู้อื่น (พ่อแม่ ครู เด็กอื่น)', FALSE),
  (26, 'impact', 'impact', 'โดยรวมคิดว่ามีปัญหาหรือไม่', FALSE),
  (27, 'impact', 'impact', 'ปัญหานี้เกิดขึ้นมานานเท่าไรแล้ว', FALSE),
  (28, 'impact', 'impact', 'ปัญหานี้ทำให้รู้สึกไม่สบายใจหรือไม่', FALSE),
  (29, 'impact', 'impact', 'ความเป็นอยู่ที่บ้าน', FALSE),
  (30, 'impact', 'impact', 'การคบเพื่อน', FALSE),
  (31, 'impact', 'impact', 'การเรียนในห้องเรียน', FALSE),
  (32, 'impact', 'impact', 'กิจกรรมยามว่าง', FALSE),
  (33, 'impact', 'impact', 'ปัญหานี้ทำให้ผู้ที่อยู่รอบข้างเกิดความยุ่งยากหรือไม่', FALSE)
ON DUPLICATE KEY UPDATE
  section = VALUES(section),
  domain = VALUES(domain),
  prompt_th = VALUES(prompt_th),
  is_reverse_scored = VALUES(is_reverse_scored),
  is_active = TRUE;
