SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS incoming_document_assignees (
  incoming_document_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  assigned_by_user_id BIGINT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (incoming_document_id, user_id),
  KEY idx_incoming_document_assignees_user (user_id, incoming_document_id),
  KEY fk_incoming_document_assignees_assigned_by (assigned_by_user_id),
  CONSTRAINT fk_incoming_document_assignees_document FOREIGN KEY (incoming_document_id) REFERENCES incoming_documents(id) ON DELETE CASCADE,
  CONSTRAINT fk_incoming_document_assignees_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_incoming_document_assignees_assigned_by FOREIGN KEY (assigned_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS incoming_document_attachments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  incoming_document_id BIGINT NOT NULL,
  storage_key VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  sha256 CHAR(64) NOT NULL,
  uploaded_by_user_id BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_incoming_document_attachments_storage_key (storage_key),
  KEY idx_incoming_document_attachments_document (incoming_document_id, created_at),
  KEY fk_incoming_document_attachments_uploader (uploaded_by_user_id),
  CONSTRAINT fk_incoming_document_attachments_document FOREIGN KEY (incoming_document_id) REFERENCES incoming_documents(id) ON DELETE CASCADE,
  CONSTRAINT fk_incoming_document_attachments_uploader FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id),
  CONSTRAINT chk_incoming_document_attachments_size CHECK (size_bytes > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
