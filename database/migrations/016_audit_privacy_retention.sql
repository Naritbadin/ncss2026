UPDATE audit_logs
SET old_values = CASE
      WHEN old_values IS NULL THEN NULL
      ELSE JSON_REMOVE(
        old_values,
        '$.birth_date','$.birthDate','$.blood_type','$.bloodType',
        '$.citizen_id','$.citizenId','$.current_address','$.currentAddress',
        '$.email','$.facebook_account','$.facebookAccount',
        '$.family_monthly_income','$.familyMonthlyIncome',
        '$.father','$.father_name','$.fatherName','$.guardian',
        '$.house_no','$.houseNo','$.line_id','$.lineId',
        '$.longitude','$.latitude','$.mother','$.mother_name','$.motherName',
        '$.password_hash','$.passwordHash','$.phone_number','$.phoneNumber',
        '$.primary_phone_number','$.primaryPhoneNumber',
        '$.registered_address','$.registeredAddress','$.salary',
        '$.spouse_name','$.spouseName','$.spouse_occupation','$.spouseOccupation',
        '$.talent','$.teacher_license_no','$.teacherLicenseNo'
      )
    END,
    new_values = CASE
      WHEN new_values IS NULL THEN NULL
      ELSE JSON_REMOVE(
        new_values,
        '$.birth_date','$.birthDate','$.blood_type','$.bloodType',
        '$.citizen_id','$.citizenId','$.current_address','$.currentAddress',
        '$.email','$.facebook_account','$.facebookAccount',
        '$.family_monthly_income','$.familyMonthlyIncome',
        '$.father','$.father_name','$.fatherName','$.guardian',
        '$.house_no','$.houseNo','$.line_id','$.lineId',
        '$.longitude','$.latitude','$.mother','$.mother_name','$.motherName',
        '$.password_hash','$.passwordHash','$.phone_number','$.phoneNumber',
        '$.primary_phone_number','$.primaryPhoneNumber',
        '$.registered_address','$.registeredAddress','$.salary',
        '$.spouse_name','$.spouseName','$.spouse_occupation','$.spouseOccupation',
        '$.talent','$.teacher_license_no','$.teacherLicenseNo'
      )
    END;

DELETE FROM audit_logs
WHERE created_at < DATE_SUB(UTC_TIMESTAMP(),INTERVAL 365 DAY);
