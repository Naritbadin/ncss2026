SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE teacher_attendance
  MODIFY status ENUM(
    'มาปฏิบัติงาน',
    'สาย',
    'ลากิจ',
    'ลาป่วย',
    'ลาคลอด',
    'ลาอุปสมบท',
    'ไปราชการ',
    'ขาด',
    'ไม่ทราบสาเหตุ'
  ) NOT NULL DEFAULT 'มาปฏิบัติงาน';
