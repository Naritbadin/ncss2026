SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE students
  ADD COLUMN profile_image_key VARCHAR(100) NULL AFTER disadvantage_status,
  ADD COLUMN profile_image_original_name VARCHAR(255) NULL AFTER profile_image_key,
  ADD COLUMN profile_image_mime_type VARCHAR(50) NULL AFTER profile_image_original_name,
  ADD COLUMN profile_image_bytes INT UNSIGNED NULL AFTER profile_image_mime_type,
  ADD COLUMN profile_image_width SMALLINT UNSIGNED NULL AFTER profile_image_bytes,
  ADD COLUMN profile_image_height SMALLINT UNSIGNED NULL AFTER profile_image_width,
  ADD COLUMN profile_image_uploaded_at DATETIME NULL AFTER profile_image_height,
  ADD COLUMN profile_image_uploaded_by_user_id BIGINT NULL AFTER profile_image_uploaded_at,
  ADD COLUMN profile_image_legacy_hidden BOOLEAN NOT NULL DEFAULT FALSE AFTER profile_image_uploaded_by_user_id,
  ADD UNIQUE KEY uq_students_profile_image_key (profile_image_key),
  ADD KEY idx_students_profile_image_uploader (profile_image_uploaded_by_user_id),
  ADD CONSTRAINT fk_students_profile_image_uploader
    FOREIGN KEY (profile_image_uploaded_by_user_id) REFERENCES users(id);

ALTER TABLE teachers
  ADD COLUMN profile_image_key VARCHAR(100) NULL AFTER training_ends_on,
  ADD COLUMN profile_image_original_name VARCHAR(255) NULL AFTER profile_image_key,
  ADD COLUMN profile_image_mime_type VARCHAR(50) NULL AFTER profile_image_original_name,
  ADD COLUMN profile_image_bytes INT UNSIGNED NULL AFTER profile_image_mime_type,
  ADD COLUMN profile_image_width SMALLINT UNSIGNED NULL AFTER profile_image_bytes,
  ADD COLUMN profile_image_height SMALLINT UNSIGNED NULL AFTER profile_image_width,
  ADD COLUMN profile_image_uploaded_at DATETIME NULL AFTER profile_image_height,
  ADD COLUMN profile_image_uploaded_by_user_id BIGINT NULL AFTER profile_image_uploaded_at,
  ADD COLUMN profile_image_legacy_hidden BOOLEAN NOT NULL DEFAULT FALSE AFTER profile_image_uploaded_by_user_id,
  ADD UNIQUE KEY uq_teachers_profile_image_key (profile_image_key),
  ADD KEY idx_teachers_profile_image_uploader (profile_image_uploaded_by_user_id),
  ADD CONSTRAINT fk_teachers_profile_image_uploader
    FOREIGN KEY (profile_image_uploaded_by_user_id) REFERENCES users(id);
