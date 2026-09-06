SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE users
  MODIFY COLUMN role ENUM('admin','teacher','executive','trainee') NOT NULL DEFAULT 'teacher';

ALTER TABLE teachers
  ADD COLUMN training_starts_on DATE NULL AFTER retire_date,
  ADD COLUMN training_ends_on DATE NULL AFTER training_starts_on,
  ADD KEY idx_teachers_training_dates (training_starts_on,training_ends_on),
  ADD CONSTRAINT chk_teachers_training_dates CHECK (
    training_starts_on IS NULL OR training_ends_on IS NULL OR training_ends_on >= training_starts_on
  );

INSERT INTO staff_positions(code,name_th,position_group,sort_order,is_active)
VALUES('trainee','นักศึกษาฝึกสอน','temporary',80,TRUE)
ON DUPLICATE KEY UPDATE
  code=VALUES(code),
  position_group=VALUES(position_group),
  sort_order=VALUES(sort_order),
  is_active=TRUE;
