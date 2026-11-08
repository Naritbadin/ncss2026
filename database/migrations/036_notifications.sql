ALTER TABLE announcements
  ADD COLUMN push_enabled tinyint(1) NOT NULL DEFAULT 0,
  ADD COLUMN push_processed_at datetime NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id bigint NOT NULL AUTO_INCREMENT,
  account_type enum('staff','student') NOT NULL,
  account_id bigint NOT NULL,
  category enum('check_in','homeroom','check_out','morning_summary','announcement') NOT NULL,
  dedupe_key varchar(190) NOT NULL,
  title varchar(180) NOT NULL,
  body varchar(255) NOT NULL,
  href varchar(255) NOT NULL,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at datetime NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notifications_dedupe (dedupe_key),
  KEY idx_notifications_inbox (account_type,account_id,created_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  account_type enum('staff','student') NOT NULL,
  account_id bigint NOT NULL,
  reminders_enabled tinyint(1) NOT NULL DEFAULT 1,
  summaries_enabled tinyint(1) NOT NULL DEFAULT 1,
  announcements_enabled tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (account_type,account_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id bigint NOT NULL AUTO_INCREMENT,
  account_type enum('staff','student') NOT NULL,
  account_id bigint NOT NULL,
  endpoint text NOT NULL,
  endpoint_hash binary(32) NOT NULL,
  p256dh varchar(512) NOT NULL,
  auth varchar(256) NOT NULL,
  device_token char(64) NOT NULL,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  disabled_at datetime NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_push_subscriptions_endpoint (endpoint_hash),
  UNIQUE KEY uq_push_subscriptions_device (device_token),
  KEY idx_push_subscriptions_account (account_type,account_id,disabled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id bigint NOT NULL AUTO_INCREMENT,
  notification_id bigint NOT NULL,
  subscription_id bigint NOT NULL,
  status enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
  attempts tinyint unsigned NOT NULL DEFAULT 0,
  next_attempt_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at datetime NULL,
  last_error varchar(120) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_delivery (notification_id,subscription_id),
  KEY idx_notification_deliveries_due (status,next_attempt_at,id),
  CONSTRAINT fk_notification_deliveries_notification FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
  CONSTRAINT fk_notification_deliveries_subscription FOREIGN KEY (subscription_id) REFERENCES push_subscriptions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
