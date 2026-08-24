SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT NOT NULL AUTO_INCREMENT,
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL,
  kind ENUM('news','update','urgent') NOT NULL DEFAULT 'news',
  audience ENUM('all','staff','students') NOT NULL DEFAULT 'all',
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NULL,
  created_by_user_id BIGINT NOT NULL,
  updated_by_user_id BIGINT NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_announcements_status_window (status,starts_at,ends_at),
  KEY idx_announcements_audience_status (audience,status,starts_at),
  KEY fk_announcements_created_by (created_by_user_id),
  KEY fk_announcements_updated_by (updated_by_user_id),
  CONSTRAINT fk_announcements_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id),
  CONSTRAINT fk_announcements_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id),
  CONSTRAINT chk_announcements_window CHECK (ends_at IS NULL OR ends_at >= starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcement_daily_dismissals (
  id BIGINT NOT NULL AUTO_INCREMENT,
  announcement_id BIGINT NOT NULL,
  staff_user_id BIGINT NULL,
  student_account_id BIGINT NULL,
  dismissed_on DATE NOT NULL,
  dismissed_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_announcement_staff_day (announcement_id,staff_user_id,dismissed_on),
  UNIQUE KEY uq_announcement_student_day (announcement_id,student_account_id,dismissed_on),
  KEY idx_announcement_dismissals_day (dismissed_on),
  KEY fk_announcement_dismissals_staff (staff_user_id),
  KEY fk_announcement_dismissals_student (student_account_id),
  CONSTRAINT fk_announcement_dismissals_announcement FOREIGN KEY (announcement_id) REFERENCES announcements(id),
  CONSTRAINT fk_announcement_dismissals_staff FOREIGN KEY (staff_user_id) REFERENCES users(id),
  CONSTRAINT fk_announcement_dismissals_student FOREIGN KEY (student_account_id) REFERENCES student_accounts(id),
  CONSTRAINT chk_announcement_dismissal_account CHECK (
    (staff_user_id IS NOT NULL AND student_account_id IS NULL) OR
    (staff_user_id IS NULL AND student_account_id IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
