type StaffProfileErrorTarget = {
  fieldName: string;
  sectionId: "personal" | "work" | "education" | "contact" | "family";
  sectionLabel: string;
};

const sections = {
  personal: "ข้อมูลส่วนตัว",
  work: "ตำแหน่งงาน",
  education: "การศึกษา",
  contact: "การติดต่อ",
  family: "ครอบครัว",
} as const;

const fields: Record<string, readonly [keyof typeof sections, string]> = {
  INVALID_USERNAME: ["personal", "username"],
  INVALID_STAFF_ROLE: ["personal", "role"],
  INVALID_EMPLOYEE_CODE: ["personal", "employeeCode"],
  INVALID_STAFF_CITIZEN_ID: ["personal", "citizenId"],
  INVALID_PREFIX_ID: ["personal", "prefixId"],
  INVALID_STAFF_FIRSTNAME: ["personal", "firstname"],
  INVALID_STAFF_LASTNAME: ["personal", "lastname"],
  INVALID_STAFF_NICKNAME: ["personal", "nickname"],
  INVALID_STAFF_BIRTH_DATE: ["personal", "birthDate"],
  INVALID_STAFF_GENDER: ["personal", "gender"],
  INVALID_NATIONALITY_ID: ["personal", "nationalityId"],
  INVALID_ETHNICITY_ID: ["personal", "ethnicityId"],
  INVALID_RELIGION_ID: ["personal", "religionId"],
  INVALID_STAFF_BLOOD_TYPE: ["personal", "bloodType"],
  INVALID_POSITION_ID: ["work", "positionId"],
  INVALID_POSITION_NUMBER: ["work", "positionNumber"],
  INVALID_PERSONNEL_TYPE: ["work", "personnelType"],
  INVALID_EMPLOYMENT_TYPE: ["work", "employmentType"],
  INVALID_ACADEMIC_STANDING: ["work", "academicStanding"],
  INVALID_APPOINTED_DATE: ["work", "appointedDate"],
  INVALID_SCHOOL_START_DATE: ["work", "schoolStartDate"],
  INVALID_CURRENT_POSITION_APPOINTED_DATE: ["work", "currentPositionAppointedDate"],
  INVALID_DEPARTMENT_ID: ["work", "primaryDepartmentId"],
  INVALID_SALARY: ["work", "salary"],
  INVALID_STAFF_STATUS: ["work", "employmentStatus"],
  INVALID_TEACHER_LICENSE_NO: ["work", "teacherLicenseNo"],
  INVALID_TEACHER_LICENSE_EXPIRES_ON: ["work", "teacherLicenseExpiresOn"],
  INVALID_TRAINING_STARTS_ON: ["work", "trainingStartsOn"],
  INVALID_TRAINING_ENDS_ON: ["work", "trainingEndsOn"],
  INVALID_TRAINING_DATES: ["work", "trainingStartsOn"],
  TRAINEE_EMPLOYMENT_TYPE_REQUIRED: ["work", "employmentType"],
  TRAINEE_POSITION_REQUIRED: ["work", "positionId"],
  INVALID_EDUCATION_LEVEL: ["education", "educationLevel"],
  INVALID_HIGHEST_QUALIFICATION: ["education", "highestQualification"],
  INVALID_MAJOR: ["education", "major"],
  INVALID_MINOR: ["education", "minor"],
  INVALID_INSTITUTION_NAME: ["education", "institutionName"],
  INVALID_EDUCATION_GRADUATION_DATE: ["education", "educationGraduationDate"],
  INVALID_CURRENT_ADDRESS: ["contact", "currentAddress"],
  INVALID_STAFF_HOUSE_NO: ["contact", "houseNo"],
  INVALID_STAFF_PHONE: ["contact", "phoneNumber"],
  INVALID_STAFF_EMAIL: ["contact", "email"],
  INVALID_FACEBOOK_ACCOUNT: ["contact", "facebookAccount"],
  INVALID_STAFF_LINE_ID: ["contact", "lineId"],
  INVALID_MARITAL_STATUS: ["family", "maritalStatus"],
  INVALID_SPOUSE_NAME: ["family", "spouseName"],
  INVALID_SPOUSE_OCCUPATION: ["family", "spouseOccupation"],
  INVALID_CHILD_COUNT: ["family", "childCount"],
  INVALID_FATHER_NAME: ["family", "fatherName"],
  INVALID_MOTHER_NAME: ["family", "motherName"],
  INVALID_REASON: ["work", "reason"],
};

export function staffProfileErrorTarget(error: unknown): StaffProfileErrorTarget | null {
  const code = error instanceof Error ? error.message : String(error);
  const match = fields[code];
  if (!match) return null;
  const [sectionId, fieldName] = match;
  return { fieldName, sectionId, sectionLabel: sections[sectionId] };
}
