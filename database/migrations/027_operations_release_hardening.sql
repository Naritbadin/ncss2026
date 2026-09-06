SET NAMES utf8mb4;
ALTER TABLE incoming_documents ADD COLUMN urgency ENUM('normal','urgent','very_urgent','most_urgent') NOT NULL DEFAULT 'normal';

CREATE TABLE IF NOT EXISTS `work_group_members` (
  work_group_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  assigned_by_user_id BIGINT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (work_group_id,user_id),
  KEY idx_work_group_members_user (user_id,work_group_id),
  CONSTRAINT fk_work_group_members_group FOREIGN KEY (work_group_id) REFERENCES work_groups(id) ON DELETE CASCADE,
  CONSTRAINT fk_work_group_members_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_work_group_members_actor FOREIGN KEY (assigned_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `upload_cleanup_jobs` (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  storage_key VARCHAR(255) NOT NULL,
  requested_by_user_id BIGINT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  last_error_code VARCHAR(80) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_upload_cleanup_key (storage_key),
  CONSTRAINT fk_upload_cleanup_actor FOREIGN KEY (requested_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_item_daily_dismissals` (
  work_item_id BIGINT NOT NULL,
  staff_user_id BIGINT NOT NULL,
  dismissed_on DATE NOT NULL,
  PRIMARY KEY (work_item_id,staff_user_id,dismissed_on),
  KEY idx_work_daily_dismissal_date (dismissed_on),
  CONSTRAINT fk_work_daily_dismissal_item FOREIGN KEY (work_item_id) REFERENCES work_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_work_daily_dismissal_staff FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
