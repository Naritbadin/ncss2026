"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { parseCsv, readCsvFormData } from "@/lib/csv";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export type ImportKind = "staff" | "students";
export type ImportIssue = { message: string; row?: number };
export type ImportPreviewRow = {
  action: "create" | "update";
  detail: string;
  key: string;
  row: number;
};
export type ImportWorkflowState = {
  csv?: string;
  errors: ImportIssue[];
  kind?: ImportKind;
  previewRows: ImportPreviewRow[];
  reason?: string;
  status: "idle" | "preview" | "success" | "error";
  summary?: {
    created: number;
    total: number;
    updated: number;
  };
};

type StudentImportRow = {
  citizenId: string;
  classroomName: string;
  firstname: string;
  lastname: string;
  prefix: string;
  row: number;
  studentCode: string;
  studentNumber: number;
};

type StaffImportRow = {
  departmentName: string;
  email: string | null;
  employeeCode: string;
  employmentType: string;
  firstname: string;
  lastname: string;
  password: string;
  phoneNumber: string | null;
  positionName: string;
  prefix: string;
  role: "admin" | "teacher" | "executive";
  row: number;
  username: string;
};

type StudentPlan = {
  classroom: RowDataPacket;
  existingStudentId: number;
  row: StudentImportRow;
};

type StaffPlan = {
  departmentId: number | null;
  existingUserId: number;
  position: { id: number; name: string };
  row: StaffImportRow;
};

const maxRows = 2000;
const maxCsvLength = 1_000_000;

function emptyState(): ImportWorkflowState {
  return { errors: [], previewRows: [], status: "idle" };
}

function required(value: string | undefined, row: number, label: string, errors: ImportIssue[]) {
  const text = String(value ?? "").trim();
  if (!text) errors.push({ row, message: `แถวที่ ${row}: กรุณาระบุ${label}` });
  return text;
}

function validateCsvSize(csv: string) {
  if (!csv.trim()) return [{ message: "กรุณาเลือกไฟล์ CSV หรือวางข้อมูล CSV ก่อน" }];
  if (csv.length > maxCsvLength) return [{ message: "ไฟล์ CSV มีขนาดใหญ่เกินไป กรุณาแบ่งไฟล์ให้น้อยกว่า 1 MB" }];
  return [];
}

function parseRows(csv: string) {
  const rows = parseCsv(csv);
  if (!rows.length) throw new Error("ไม่พบแถวข้อมูล กรุณาตรวจสอบไฟล์ CSV");
  if (rows.length > maxRows) throw new Error(`ไฟล์มี ${rows.length} แถว เกินขีดจำกัด ${maxRows} แถวต่อครั้ง`);
  return rows;
}

async function activeYearId(connection: Awaited<ReturnType<typeof db.getConnection>>) {
  const [years] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const id = Number(years[0]?.id);
  if (!id) throw new Error("ยังไม่มีปีการศึกษาที่ใช้งานอยู่ กรุณาตั้งค่าปีการศึกษาก่อนนำเข้า");
  return id;
}

function normalizeStudentRows(csv: string) {
  const parsed = parseRows(csv);
  const errors: ImportIssue[] = [];
  const rows = parsed.map((item, index) => {
    const row = index + 2;
    const studentCode = required(item.student_code, row, "รหัสนักเรียน", errors);
    const prefix = required(item.prefix, row, "คำนำหน้า", errors);
    const firstname = required(item.firstname, row, "ชื่อ", errors);
    const lastname = required(item.lastname, row, "นามสกุล", errors);
    const classroomName = required(item.classroom_name, row, "ห้องเรียน เช่น ม.1/1", errors);
    const studentNumberText = required(item.student_number, row, "เลขที่", errors);
    const studentNumber = Number(studentNumberText);

    if (studentNumberText && (!Number.isInteger(studentNumber) || studentNumber <= 0)) {
      errors.push({ row, message: `แถวที่ ${row}: เลขที่ต้องเป็นตัวเลขมากกว่า 0` });
    }

    return {
      citizenId: item.citizen_id ?? "",
      classroomName,
      firstname,
      lastname,
      prefix,
      row,
      studentCode,
      studentNumber,
    };
  });

  const seenCodes = new Set<string>();
  const seenClassNumbers = new Set<string>();
  for (const row of rows) {
    if (row.studentCode) {
      if (seenCodes.has(row.studentCode)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: รหัสนักเรียนซ้ำในไฟล์เดียวกัน` });
      seenCodes.add(row.studentCode);
    }
    if (row.classroomName && Number.isInteger(row.studentNumber)) {
      const key = `${row.classroomName}:${row.studentNumber}`;
      if (seenClassNumbers.has(key)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: ห้อง ${row.classroomName} มีเลขที่ ${row.studentNumber} ซ้ำในไฟล์เดียวกัน` });
      seenClassNumbers.add(key);
    }
  }

  return { errors, rows };
}

async function planStudentImport(connection: Awaited<ReturnType<typeof db.getConnection>>, csv: string) {
  const { errors, rows } = normalizeStudentRows(csv);
  if (errors.length) return { errors, plans: [] as StudentPlan[], previewRows: [] as ImportPreviewRow[] };

  const yearId = await activeYearId(connection);
  const plans: StudentPlan[] = [];
  const previewRows: ImportPreviewRow[] = [];

  for (const row of rows) {
    const [classrooms] = await connection.execute<RowDataPacket[]>(
      `SELECT id,class_level,room,name FROM classrooms WHERE academic_year_id=:yearId AND name=:classroomName LIMIT 1`,
      { classroomName: row.classroomName, yearId },
    );
    const classroom = classrooms[0];
    if (!classroom) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: ไม่พบห้อง ${row.classroomName} ในปีการศึกษาปัจจุบัน` });
      continue;
    }

    const [existing] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM students WHERE student_code=:studentCode AND deleted_at IS NULL LIMIT 1`,
      { studentCode: row.studentCode },
    );
    const existingStudentId = Number(existing[0]?.id);

    const [numberDuplicates] = await connection.execute<RowDataPacket[]>(
      `SELECT s.student_code
       FROM student_enrollments se
       INNER JOIN students s ON s.id=se.student_id
       WHERE se.classroom_id=:classroomId AND se.student_number=:studentNumber
         AND s.student_code<>:studentCode
       LIMIT 1`,
      { classroomId: classroom.id, studentCode: row.studentCode, studentNumber: row.studentNumber },
    );
    if (numberDuplicates[0]) {
      errors.push({
        row: row.row,
        message: `แถวที่ ${row.row}: เลขที่ ${row.studentNumber} ในห้อง ${row.classroomName} ถูกใช้แล้วโดยรหัส ${numberDuplicates[0].student_code}`,
      });
      continue;
    }

    plans.push({ classroom, existingStudentId, row });
    previewRows.push({
      action: existingStudentId ? "update" : "create",
      detail: `${row.prefix}${row.firstname} ${row.lastname} · ${row.classroomName} เลขที่ ${row.studentNumber}`,
      key: row.studentCode,
      row: row.row,
    });
  }

  return { errors, plans, previewRows };
}

function normalizeStaffRows(csv: string) {
  const parsed = parseRows(csv);
  const errors: ImportIssue[] = [];
  const rows = parsed.map((item, index) => {
    const row = index + 2;
    const username = required(item.username, row, "ชื่อผู้ใช้", errors);
    const employeeCode = (item.employee_code || username).trim();
    const role = (item.role || "teacher").trim();
    const prefix = required(item.prefix, row, "คำนำหน้า", errors);
    const firstname = required(item.firstname, row, "ชื่อ", errors);
    const lastname = required(item.lastname, row, "นามสกุล", errors);
    const password = (item.password ?? "").trim();

    if (!["admin", "teacher", "executive"].includes(role)) {
      errors.push({ row, message: `แถวที่ ${row}: role ต้องเป็น admin, teacher หรือ executive เท่านั้น` });
    }
    if (password && password.length < 8) {
      errors.push({ row, message: `แถวที่ ${row}: รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร` });
    }

    return {
      departmentName: (item.department_name ?? "").trim(),
      email: (item.email ?? "").trim() || null,
      employeeCode,
      employmentType: (item.employment_type ?? "civil_servant").trim() || "civil_servant",
      firstname,
      lastname,
      password,
      phoneNumber: (item.phone_number ?? "").trim() || null,
      positionName: (item.position_name ?? "ครู").trim() || "ครู",
      prefix,
      role: role as StaffImportRow["role"],
      row,
      username,
    };
  });

  const seenUsernames = new Set<string>();
  const seenCodes = new Set<string>();
  for (const row of rows) {
    if (row.username) {
      if (seenUsernames.has(row.username)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: username ซ้ำในไฟล์เดียวกัน` });
      seenUsernames.add(row.username);
    }
    if (row.employeeCode) {
      if (seenCodes.has(row.employeeCode)) errors.push({ row: row.row, message: `แถวที่ ${row.row}: employee_code ซ้ำในไฟล์เดียวกัน` });
      seenCodes.add(row.employeeCode);
    }
  }

  return { errors, rows };
}

async function getOrCreateStaffPosition(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  name: string,
  role: string,
  dryRun: boolean,
) {
  if (!dryRun) {
    await connection.execute(
      `INSERT IGNORE INTO staff_positions(name_th,position_group,sort_order)
       VALUES(:name,:positionGroup,100)`,
      { name, positionGroup: role === "executive" ? "executive" : "teacher" },
    );
  }
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id,name_th FROM staff_positions WHERE name_th=:name LIMIT 1`,
    { name },
  );
  if (!rows[0] && dryRun) return { id: 0, name };
  if (!rows[0]) throw new Error(`ไม่สามารถสร้างหรืออ่านตำแหน่ง ${name}`);
  return { id: Number(rows[0].id), name: String(rows[0].name_th) };
}

async function getOrCreateStaffDepartment(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  name: string,
  dryRun: boolean,
) {
  if (!name) return null;
  if (!dryRun) {
    await connection.execute(
      `INSERT IGNORE INTO staff_departments(name_th,sort_order) VALUES(:name,100)`,
      { name },
    );
  }
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM staff_departments WHERE name_th=:name LIMIT 1`,
    { name },
  );
  if (!rows[0] && dryRun) return 0;
  return rows[0] ? Number(rows[0].id) : null;
}

async function planStaffImport(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  csv: string,
  dryRun: boolean,
) {
  const { errors, rows } = normalizeStaffRows(csv);
  if (errors.length) return { errors, plans: [] as StaffPlan[], previewRows: [] as ImportPreviewRow[] };

  const plans: StaffPlan[] = [];
  const previewRows: ImportPreviewRow[] = [];

  for (const row of rows) {
    const [existingRows] = await connection.execute<RowDataPacket[]>(
      `SELECT u.id user_id,t.id teacher_id
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.username=:username OR t.employee_code=:employeeCode`,
      { employeeCode: row.employeeCode, username: row.username },
    );
    const userIds = new Set(existingRows.map((item) => Number(item.user_id)).filter(Boolean));
    if (userIds.size > 1) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: username และ employee_code ไปตรงกับคนละบัญชี กรุณาตรวจสอบก่อนนำเข้า` });
      continue;
    }

    const existingUserId = Number(existingRows[0]?.user_id);
    if (!existingUserId && row.password.length < 8) {
      errors.push({ row: row.row, message: `แถวที่ ${row.row}: บุคลากรใหม่ต้องมี password อย่างน้อย 8 ตัวอักษร` });
      continue;
    }

    const position = await getOrCreateStaffPosition(connection, row.positionName, row.role, dryRun);
    const departmentId = await getOrCreateStaffDepartment(connection, row.departmentName, dryRun);

    plans.push({ departmentId, existingUserId, position, row });
    previewRows.push({
      action: existingUserId ? "update" : "create",
      detail: `${row.prefix}${row.firstname} ${row.lastname} · ${row.positionName}${row.departmentName ? ` · ${row.departmentName}` : ""}`,
      key: row.username,
      row: row.row,
    });
  }

  return { errors, plans, previewRows };
}

function stateFromError(kind: ImportKind | undefined, csv: string, reason: string, error: unknown): ImportWorkflowState {
  const message = error instanceof Error ? error.message : "เกิดข้อผิดพลาดระหว่างนำเข้า";
  return { csv, errors: [{ message }], kind, previewRows: [], reason, status: "error" };
}

async function previewImport(kind: ImportKind, csv: string, reason: string): Promise<ImportWorkflowState> {
  const sizeErrors = validateCsvSize(csv);
  if (sizeErrors.length) return { csv, errors: sizeErrors, kind, previewRows: [], reason, status: "error" };

  const connection = await db.getConnection();
  try {
    const result = kind === "students"
      ? await planStudentImport(connection, csv)
      : await planStaffImport(connection, csv, true);
    const created = result.previewRows.filter((row) => row.action === "create").length;
    const updated = result.previewRows.filter((row) => row.action === "update").length;
    return {
      csv,
      errors: result.errors,
      kind,
      previewRows: result.previewRows.slice(0, 30),
      reason,
      status: result.errors.length ? "error" : "preview",
      summary: { created, total: result.previewRows.length, updated },
    };
  } catch (error) {
    return stateFromError(kind, csv, reason, error);
  } finally {
    connection.release();
  }
}

async function commitStudentImport(
  connection: Awaited<ReturnType<typeof db.getConnection>>,
  plans: StudentPlan[],
  adminId: number,
) {
  const yearId = await activeYearId(connection);
  let created = 0;
  let updated = 0;

  for (const plan of plans) {
    const { classroom, existingStudentId, row } = plan;
    let studentId = existingStudentId;

    if (!studentId) {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO students(student_code,citizen_id,prefix,firstname,lastname,class_level,room,advisor_id,status,current_status_code,admission_academic_year_id)
         VALUES(:studentCode,:citizenId,:prefix,:firstname,:lastname,:classLevel,:room,:advisorId,'กำลังศึกษา','studying',:yearId)`,
        {
          advisorId: adminId,
          citizenId: row.citizenId || null,
          classLevel: classroom.class_level,
          firstname: row.firstname,
          lastname: row.lastname,
          prefix: row.prefix,
          room: classroom.room,
          studentCode: row.studentCode,
          yearId,
        },
      );
      studentId = Number(result.insertId);
      created += 1;
    } else {
      await connection.execute(
        `UPDATE students
         SET citizen_id=:citizenId,prefix=:prefix,firstname=:firstname,lastname=:lastname,
             class_level=:classLevel,room=:room,current_status_code='studying',status='กำลังศึกษา'
         WHERE id=:studentId`,
        {
          citizenId: row.citizenId || null,
          classLevel: classroom.class_level,
          firstname: row.firstname,
          lastname: row.lastname,
          prefix: row.prefix,
          room: classroom.room,
          studentId,
        },
      );
      updated += 1;
    }

    await connection.execute(
      `INSERT INTO student_enrollments(academic_year_id,student_id,classroom_id,student_number,status,enrolled_at)
       VALUES(:yearId,:studentId,:classroomId,:studentNumber,'กำลังศึกษา',CURDATE())
       ON DUPLICATE KEY UPDATE classroom_id=VALUES(classroom_id),student_number=VALUES(student_number),status=VALUES(status),exited_at=NULL`,
      { classroomId: classroom.id, studentId, studentNumber: row.studentNumber, yearId },
    );
  }

  return { created, total: plans.length, updated };
}

async function commitStaffImport(connection: Awaited<ReturnType<typeof db.getConnection>>, plans: StaffPlan[]) {
  let created = 0;
  let updated = 0;

  for (const plan of plans) {
    const { departmentId, existingUserId, position, row } = plan;
    let userId = existingUserId;

    if (!userId) {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO users(username,password_hash,prefix,firstname,lastname,role)
         VALUES(:username,:passwordHash,:prefix,:firstname,:lastname,:role)`,
        {
          firstname: row.firstname,
          lastname: row.lastname,
          passwordHash: hashPassword(row.password),
          prefix: row.prefix,
          role: row.role,
          username: row.username,
        },
      );
      userId = Number(result.insertId);
      created += 1;
    } else {
      await connection.execute(
        row.password
          ? `UPDATE users SET username=:username,password_hash=:passwordHash,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role,session_version=session_version+1 WHERE id=:userId`
          : `UPDATE users SET username=:username,prefix=:prefix,firstname=:firstname,lastname=:lastname,role=:role WHERE id=:userId`,
        row.password
          ? {
              firstname: row.firstname,
              lastname: row.lastname,
              passwordHash: hashPassword(row.password),
              prefix: row.prefix,
              role: row.role,
              userId,
              username: row.username,
            }
          : {
              firstname: row.firstname,
              lastname: row.lastname,
              prefix: row.prefix,
              role: row.role,
              userId,
              username: row.username,
            },
      );
      updated += 1;
    }

    await connection.execute(
      `INSERT INTO teachers
        (user_id,employee_code,prefix,firstname,lastname,position_id,position_name,
         primary_department_id,employment_type,employment_status,phone_number,email)
       VALUES
        (:userId,:employeeCode,:prefix,:firstname,:lastname,:positionId,:positionName,
         :departmentId,:employmentType,'ปฏิบัติงาน',:phoneNumber,:email)
       ON DUPLICATE KEY UPDATE
         employee_code=VALUES(employee_code),prefix=VALUES(prefix),firstname=VALUES(firstname),lastname=VALUES(lastname),
         position_id=VALUES(position_id),position_name=VALUES(position_name),primary_department_id=VALUES(primary_department_id),
         employment_type=VALUES(employment_type),phone_number=VALUES(phone_number),email=VALUES(email),deleted_at=NULL`,
      {
        departmentId: departmentId || null,
        email: row.email,
        employeeCode: row.employeeCode,
        employmentType: row.employmentType,
        firstname: row.firstname,
        lastname: row.lastname,
        phoneNumber: row.phoneNumber,
        positionId: position.id,
        positionName: position.name,
        prefix: row.prefix,
        userId,
      },
    );
  }

  return { created, total: plans.length, updated };
}

async function commitImport(kind: ImportKind, csv: string, reason: string): Promise<ImportWorkflowState> {
  const admin = await requireRole(["admin"]);
  const sizeErrors = validateCsvSize(csv);
  if (sizeErrors.length) return { csv, errors: sizeErrors, kind, previewRows: [], reason, status: "error" };
  if (!reason) return { csv, errors: [{ message: "กรุณาระบุเหตุผลการนำเข้าเพื่อบันทึก audit log" }], kind, previewRows: [], reason, status: "error" };

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const result = kind === "students"
      ? await planStudentImport(connection, csv)
      : await planStaffImport(connection, csv, false);

    if (result.errors.length) {
      await connection.rollback();
      return { csv, errors: result.errors, kind, previewRows: result.previewRows, reason, status: "error" };
    }

    const summary = kind === "students"
      ? await commitStudentImport(connection, result.plans as StudentPlan[], admin.id)
      : await commitStaffImport(connection, result.plans as StaffPlan[]);

    await connection.execute(
      `INSERT INTO audit_logs(actor_user_id,action,entity_table,new_values,reason)
       VALUES(:adminId,:action,:entityTable,:newValues,:reason)`,
      {
        action: kind === "students" ? "import_students_csv" : "import_staff_csv",
        adminId: admin.id,
        entityTable: kind === "students" ? "students" : "users",
        newValues: JSON.stringify(summary),
        reason,
      },
    );
    await connection.commit();

    revalidatePath("/admin/import-export");
    revalidatePath("/admin/people");
    revalidatePath("/people");
    revalidatePath("/homeroom");
    revalidatePath("/reports/attendance");
    revalidatePath("/reports/staff");

    return { csv: "", errors: [], kind, previewRows: [], reason: "", status: "success", summary };
  } catch (error) {
    await connection.rollback();
    return stateFromError(kind, csv, reason, error);
  } finally {
    connection.release();
  }
}

export async function importWorkflowAction(
  _previousState: ImportWorkflowState,
  formData: FormData,
): Promise<ImportWorkflowState> {
  await requireRole(["admin"]);
  const kind = String(formData.get("kind") ?? "") as ImportKind;
  const intent = String(formData.get("intent") ?? "preview");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!["students", "staff"].includes(kind)) {
    return { ...emptyState(), errors: [{ message: "ไม่พบประเภทข้อมูลที่ต้องการนำเข้า" }], status: "error" };
  }

  const csv = intent === "commit"
    ? String(formData.get("csv") ?? "")
    : (await readCsvFormData(formData)).trim();

  return intent === "commit"
    ? commitImport(kind, csv, reason)
    : previewImport(kind, csv, reason);
}
