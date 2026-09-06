SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE student_attendance
  MODIFY COLUMN status ENUM(
    'มาเรียน',
    'กิจกรรม',
    'ขออนุญาตเข้าสาย',
    'สาย',
    'ลาป่วย',
    'ลากิจ',
    'ขาด'
  ) COLLATE utf8mb4_unicode_ci DEFAULT 'มาเรียน';

ALTER TABLE student_attendance_records
  MODIFY COLUMN status ENUM(
    'มาเรียน',
    'กิจกรรม',
    'ขออนุญาตเข้าสาย',
    'สาย',
    'ลาป่วย',
    'ลากิจ',
    'ขาด'
  ) COLLATE utf8mb4_unicode_ci DEFAULT 'มาเรียน';
