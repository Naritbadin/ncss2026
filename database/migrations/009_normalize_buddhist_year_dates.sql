SET NAMES utf8mb4;
SET time_zone = '+07:00';

UPDATE students
SET birth_date = DATE_SUB(birth_date, INTERVAL 543 YEAR)
WHERE birth_date IS NOT NULL AND YEAR(birth_date) BETWEEN 2400 AND 2999;

UPDATE students
SET admission_date = DATE_SUB(admission_date, INTERVAL 543 YEAR)
WHERE admission_date IS NOT NULL AND YEAR(admission_date) BETWEEN 2400 AND 2999;

UPDATE students
SET graduation_date = DATE_SUB(graduation_date, INTERVAL 543 YEAR)
WHERE graduation_date IS NOT NULL AND YEAR(graduation_date) BETWEEN 2400 AND 2999;

UPDATE teachers
SET hire_date = DATE_SUB(hire_date, INTERVAL 543 YEAR)
WHERE hire_date IS NOT NULL AND YEAR(hire_date) BETWEEN 2400 AND 2999;

UPDATE teachers
SET retire_date = DATE_SUB(retire_date, INTERVAL 543 YEAR)
WHERE retire_date IS NOT NULL AND YEAR(retire_date) BETWEEN 2400 AND 2999;

UPDATE student_enrollments
SET enrolled_at = DATE_SUB(enrolled_at, INTERVAL 543 YEAR)
WHERE enrolled_at IS NOT NULL AND YEAR(enrolled_at) BETWEEN 2400 AND 2999;

UPDATE student_enrollments
SET exited_at = DATE_SUB(exited_at, INTERVAL 543 YEAR)
WHERE exited_at IS NOT NULL AND YEAR(exited_at) BETWEEN 2400 AND 2999;

UPDATE student_status_history
SET changed_on = DATE_SUB(changed_on, INTERVAL 543 YEAR)
WHERE changed_on IS NOT NULL AND YEAR(changed_on) BETWEEN 2400 AND 2999;

UPDATE staff_employment_history
SET effective_on = DATE_SUB(effective_on, INTERVAL 543 YEAR)
WHERE effective_on IS NOT NULL AND YEAR(effective_on) BETWEEN 2400 AND 2999;
