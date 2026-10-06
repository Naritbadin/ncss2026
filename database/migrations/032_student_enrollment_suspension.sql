SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE student_enrollments
  MODIFY COLUMN status ENUM(
    'กำลังศึกษา',
    'ย้ายออก',
    'ออกกลางคัน',
    'พักการเรียน',
    'สำเร็จการศึกษา'
  ) COLLATE utf8mb4_unicode_ci DEFAULT 'กำลังศึกษา';
