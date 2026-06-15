SET NAMES utf8mb4;
SET time_zone = '+07:00';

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
  CONSTRAINT fk_calendar_events_user FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO school_calendar (calendar_date, day_type, title, created_by_user_id) VALUES
  ('2026-01-01','holiday','วันขึ้นปีใหม่',NULL),
  ('2026-01-02','holiday','วันหยุดราชการเพิ่มเป็นกรณีพิเศษ',NULL),
  ('2026-03-03','holiday','วันมาฆบูชา',NULL),
  ('2026-04-06','holiday','วันจักรี',NULL),
  ('2026-04-13','holiday','วันสงกรานต์',NULL),
  ('2026-04-14','holiday','วันสงกรานต์',NULL),
  ('2026-04-15','holiday','วันสงกรานต์',NULL),
  ('2026-05-01','holiday','วันแรงงานแห่งชาติ',NULL),
  ('2026-05-04','holiday','วันฉัตรมงคล',NULL),
  ('2026-06-01','holiday','วันหยุดชดเชยวันวิสาขบูชา',NULL),
  ('2026-06-03','holiday','วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี',NULL),
  ('2026-07-28','holiday','วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว',NULL),
  ('2026-07-29','holiday','วันอาสาฬหบูชา',NULL),
  ('2026-07-30','holiday','วันเข้าพรรษา',NULL),
  ('2026-08-12','holiday','วันแม่แห่งชาติ',NULL),
  ('2026-10-13','holiday','วันนวมินทรมหาราช',NULL),
  ('2026-10-23','holiday','วันปิยมหาราช',NULL),
  ('2026-12-07','holiday','วันหยุดชดเชยวันชาติและวันพ่อแห่งชาติ',NULL),
  ('2026-12-10','holiday','วันรัฐธรรมนูญ',NULL),
  ('2026-12-31','holiday','วันสิ้นปี',NULL)
ON DUPLICATE KEY UPDATE title=VALUES(title);
