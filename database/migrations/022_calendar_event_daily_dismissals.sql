SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS calendar_event_daily_dismissals (
  id BIGINT NOT NULL AUTO_INCREMENT,
  calendar_event_id BIGINT NOT NULL,
  staff_user_id BIGINT NULL,
  student_account_id BIGINT NULL,
  dismissed_on DATE NOT NULL,
  dismissed_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_calendar_event_staff_day (calendar_event_id,staff_user_id,dismissed_on),
  UNIQUE KEY uq_calendar_event_student_day (calendar_event_id,student_account_id,dismissed_on),
  KEY idx_calendar_event_dismissals_day (dismissed_on),
  KEY fk_calendar_event_dismissals_staff (staff_user_id),
  KEY fk_calendar_event_dismissals_student (student_account_id),
  CONSTRAINT fk_calendar_event_dismissals_event FOREIGN KEY (calendar_event_id) REFERENCES school_calendar_events(id) ON DELETE CASCADE,
  CONSTRAINT fk_calendar_event_dismissals_staff FOREIGN KEY (staff_user_id) REFERENCES users(id),
  CONSTRAINT fk_calendar_event_dismissals_student FOREIGN KEY (student_account_id) REFERENCES student_accounts(id),
  CONSTRAINT chk_calendar_event_dismissal_account CHECK (
    (staff_user_id IS NOT NULL AND student_account_id IS NULL) OR
    (staff_user_id IS NULL AND student_account_id IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
