SET NAMES utf8mb4;
SET time_zone = '+07:00';

ALTER TABLE teachers
  MODIFY employment_status ENUM('ปฏิบัติงาน','ย้าย','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา') DEFAULT 'ปฏิบัติงาน';

UPDATE teachers SET employment_status='ย้ายออก' WHERE employment_status='ย้าย';

ALTER TABLE teachers
  MODIFY employment_status ENUM('ปฏิบัติงาน','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา') DEFAULT 'ปฏิบัติงาน';
