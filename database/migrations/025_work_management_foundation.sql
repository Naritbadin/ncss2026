SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS work_groups (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  name_th VARCHAR(150) NOT NULL,
  description VARCHAR(255) NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_work_groups_code (code),
  UNIQUE KEY uq_work_groups_name (name_th),
  KEY idx_work_groups_active_order (is_active, sort_order, name_th)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO work_groups(code,name_th,description,sort_order,is_active) VALUES
  ('ACADEMIC','บริหารวิชาการ','งานวิชาการ หลักสูตร การเรียนการสอน และการวัดผล',10,1),
  ('BUDGET','บริหารงบประมาณ','งานงบประมาณ การเงิน บัญชี และพัสดุ',20,1),
  ('PERSONNEL','บริหารงานบุคคล','งานบุคลากร อัตรากำลัง และการพัฒนาบุคลากร',30,1),
  ('GENERAL','บริหารทั่วไป','งานธุรการ อาคารสถานที่ ชุมชน และงานทั่วไป',40,1)
ON DUPLICATE KEY UPDATE
  name_th=VALUES(name_th),
  description=VALUES(description),
  sort_order=VALUES(sort_order);

CREATE TABLE IF NOT EXISTS incoming_document_receipt_counters (
  buddhist_year SMALLINT UNSIGNED PRIMARY KEY,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_receipt_counter_year CHECK (buddhist_year BETWEEN 2400 AND 3000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS incoming_documents (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  receipt_year_buddhist SMALLINT UNSIGNED NOT NULL,
  receipt_number INT UNSIGNED NOT NULL,
  received_on DATE NOT NULL,
  document_number VARCHAR(120) NULL,
  document_date DATE NULL,
  subject VARCHAR(255) NOT NULL,
  sender VARCHAR(255) NULL,
  work_group_id BIGINT NOT NULL,
  note TEXT NULL,
  created_by_user_id BIGINT NOT NULL,
  updated_by_user_id BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_incoming_documents_receipt (receipt_year_buddhist, receipt_number),
  KEY idx_incoming_documents_received (received_on, receipt_number),
  KEY idx_incoming_documents_group_received (work_group_id, received_on),
  KEY idx_incoming_documents_document_number (document_number),
  CONSTRAINT chk_incoming_documents_receipt_year CHECK (receipt_year_buddhist BETWEEN 2400 AND 3000),
  CONSTRAINT chk_incoming_documents_receipt_number CHECK (receipt_number > 0),
  CONSTRAINT fk_incoming_documents_work_group FOREIGN KEY (work_group_id) REFERENCES work_groups(id),
  CONSTRAINT fk_incoming_documents_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id),
  CONSTRAINT fk_incoming_documents_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS work_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  incoming_document_id BIGINT NULL,
  work_group_id BIGINT NOT NULL,
  title VARCHAR(255) NOT NULL,
  details TEXT NULL,
  starts_on DATE NULL,
  ends_on DATE NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  status ENUM('in_progress','completed') NOT NULL DEFAULT 'in_progress',
  show_on_calendar TINYINT(1) NOT NULL DEFAULT 0,
  is_hidden TINYINT(1) NOT NULL DEFAULT 0,
  completed_at DATETIME NULL,
  completed_by_user_id BIGINT NULL,
  hidden_at DATETIME NULL,
  hidden_by_user_id BIGINT NULL,
  created_by_user_id BIGINT NOT NULL,
  updated_by_user_id BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_work_items_status_dates (status, starts_on, ends_on),
  KEY idx_work_items_group_status (work_group_id, status),
  KEY idx_work_items_calendar (show_on_calendar, is_hidden, starts_on, ends_on),
  KEY idx_work_items_source_document (incoming_document_id),
  CONSTRAINT chk_work_items_dates CHECK (
    (starts_on IS NULL AND ends_on IS NULL AND start_time IS NULL AND end_time IS NULL)
    OR (starts_on IS NOT NULL AND ends_on IS NOT NULL AND ends_on >= starts_on)
  ),
  CONSTRAINT chk_work_items_same_day_times CHECK (
    starts_on IS NULL OR ends_on IS NULL OR starts_on <> ends_on
    OR start_time IS NULL OR end_time IS NULL OR end_time >= start_time
  ),
  CONSTRAINT chk_work_items_calendar_date CHECK (show_on_calendar = 0 OR starts_on IS NOT NULL),
  CONSTRAINT chk_work_items_completion CHECK (
    (status = 'in_progress' AND completed_at IS NULL AND completed_by_user_id IS NULL)
    OR (status = 'completed' AND completed_at IS NOT NULL AND completed_by_user_id IS NOT NULL)
  ),
  CONSTRAINT chk_work_items_hidden CHECK (
    (is_hidden = 0 AND hidden_at IS NULL AND hidden_by_user_id IS NULL)
    OR (is_hidden = 1 AND hidden_at IS NOT NULL AND hidden_by_user_id IS NOT NULL)
  ),
  CONSTRAINT fk_work_items_source_document FOREIGN KEY (incoming_document_id) REFERENCES incoming_documents(id),
  CONSTRAINT fk_work_items_work_group FOREIGN KEY (work_group_id) REFERENCES work_groups(id),
  CONSTRAINT fk_work_items_completed_by FOREIGN KEY (completed_by_user_id) REFERENCES users(id),
  CONSTRAINT fk_work_items_hidden_by FOREIGN KEY (hidden_by_user_id) REFERENCES users(id),
  CONSTRAINT fk_work_items_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id),
  CONSTRAINT fk_work_items_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS work_item_assignees (
  work_item_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  assigned_by_user_id BIGINT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (work_item_id, user_id),
  KEY idx_work_item_assignees_user (user_id, work_item_id),
  CONSTRAINT fk_work_item_assignees_work_item FOREIGN KEY (work_item_id) REFERENCES work_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_work_item_assignees_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_work_item_assignees_assigned_by FOREIGN KEY (assigned_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
