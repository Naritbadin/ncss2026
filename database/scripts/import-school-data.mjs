import fs from "node:fs";
import mysql from "mysql2/promise";

const DEFAULT_YEAR_ID = 1;
const STAFF_FILE =
  process.env.STAFF_FILE || "C:/Users/naris/OneDrive/Desktop/รายชื่อบุคลากร.txt";
const STUDENT_FILE =
  process.env.STUDENT_FILE || "C:/Users/naris/OneDrive/Desktop/รายชื่อนักเรียน.txt";
const dryRun = process.argv.includes("--dry-run");
const staffOnly = process.argv.includes("--staff-only");

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && next === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
}

function readCsv(filePath) {
  const content = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const headers = parseCsvLine(lines[0]);

  return lines.slice(1).map((line, index) => {
    const cells = parseCsvLine(line);
    const row = { rowNumber: index + 2 };

    headers.forEach((header, cellIndex) => {
      row[header] = cells[cellIndex]?.trim() || "";
    });

    return row;
  });
}

function parseClassLabel(label) {
  const normalized = label.trim();
  const match = normalized.match(/^(ม\.\d+)(?:\/(\d+))?$/);

  if (!match) {
    return null;
  }

  return {
    classLevel: match[1],
    room: match[2] ? Number(match[2]) : 1,
    name: normalized,
  };
}

function roleForAssignment(assignment) {
  return assignment === "ผอ" || assignment === "รอง ผอ" || assignment === "ธุรการ"
    ? "admin"
    : "teacher";
}

function teacherUsername(index) {
  return `t${String(index + 1).padStart(3, "0")}`;
}

function sslConfig(url) {
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const ca = certPath
    ? fs.readFileSync(certPath, "utf8").trim()
    : (process.env.DATABASE_CA_CERT || "").replace(/\\n/g, "\n").trim();

  return sslMode && sslMode.toUpperCase() === "REQUIRED"
    ? { ca, minVersion: "TLSv1.2", rejectUnauthorized: true }
    : undefined;
}

function validateRows(staffRows, studentRows) {
  const issues = [];
  const studentCodes = new Set();

  staffRows.forEach((row) => {
    if (!row["ที่ปรึกษาชั้น"] || !row["ชื่อ"] || !row["นามสกุล"]) {
      issues.push(`staff row ${row.rowNumber}: missing required fields`);
    }
  });

  if (staffOnly) {
    return issues;
  }

  studentRows.forEach((row) => {
    const classInfo = parseClassLabel(row["ชั้นเรียน"]);

    if (!classInfo) {
      issues.push(`student row ${row.rowNumber}: invalid class label`);
    }

    if (!row["รหัสนักเรียน"]) {
      issues.push(`student row ${row.rowNumber}: missing student_code`);
    }

    if (studentCodes.has(row["รหัสนักเรียน"])) {
      issues.push(`student row ${row.rowNumber}: duplicate student_code`);
    }

    studentCodes.add(row["รหัสนักเรียน"]);
  });

  return issues;
}

async function upsertUser(connection, user) {
  await connection.execute(
    `INSERT INTO users (username, password_hash, prefix, firstname, lastname, role)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      prefix = VALUES(prefix),
      firstname = VALUES(firstname),
      lastname = VALUES(lastname),
      role = VALUES(role),
      updated_at = CURRENT_TIMESTAMP,
      deleted_at = NULL`,
    [
      user.username,
      user.passwordHash,
      user.prefix,
      user.firstname,
      user.lastname,
      user.role,
    ],
  );

  const [rows] = await connection.execute(
    "SELECT id FROM users WHERE username = ? LIMIT 1",
    [user.username],
  );

  return rows[0].id;
}

async function upsertTeacher(connection, teacher) {
  await connection.execute(
    `INSERT INTO teachers
      (user_id, employee_code, prefix, firstname, lastname, position_name, employment_status, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, 'ปฏิบัติงาน', NULL)
     ON DUPLICATE KEY UPDATE
      user_id = VALUES(user_id),
      prefix = VALUES(prefix),
      firstname = VALUES(firstname),
      lastname = VALUES(lastname),
      position_name = VALUES(position_name),
      employment_status = 'ปฏิบัติงาน',
      deleted_at = NULL`,
    [
      teacher.userId,
      teacher.employeeCode,
      teacher.prefix,
      teacher.firstname,
      teacher.lastname,
      teacher.positionName,
    ],
  );
}

async function upsertClassroom(connection, classInfo) {
  await connection.execute(
    `INSERT INTO classrooms (academic_year_id, class_level, room, name)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name)`,
    [DEFAULT_YEAR_ID, classInfo.classLevel, classInfo.room, classInfo.name],
  );

  const [rows] = await connection.execute(
    `SELECT id
     FROM classrooms
     WHERE academic_year_id = ?
      AND class_level = ?
      AND room = ?
     LIMIT 1`,
    [DEFAULT_YEAR_ID, classInfo.classLevel, classInfo.room],
  );

  return rows[0].id;
}

async function upsertAdvisor(connection, classroomId, userId) {
  await connection.execute(
    `SELECT id FROM classrooms WHERE id=? FOR UPDATE`,
    [classroomId],
  );
  const [existing] = await connection.execute(
    `SELECT id FROM classroom_advisors WHERE classroom_id=? AND teacher_user_id=? LIMIT 1`,
    [classroomId, userId],
  );
  if (existing[0]) return;
  const [primary] = await connection.execute(
    `SELECT id FROM classroom_advisors WHERE classroom_id=? AND is_primary=TRUE LIMIT 1`,
    [classroomId],
  );
  await connection.execute(
    `INSERT INTO classroom_advisors (classroom_id, teacher_user_id, is_primary)
     VALUES (?, ?, ?)`,
    [classroomId, userId, primary.length === 0],
  );
}

async function upsertStudent(connection, student, classroomId) {
  const [existing] = await connection.execute(
    `SELECT s.deleted_at,s.status,s.current_status_code,
       se.id enrollment_id,se.classroom_id,se.student_number,se.status enrollment_status
     FROM students s
     LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=?
     WHERE s.student_code=? FOR UPDATE`,
    [DEFAULT_YEAR_ID, student.studentCode],
  );
  const previous = existing[0];
  if (previous && (
    previous.deleted_at
    || (previous.current_status_code ? previous.current_status_code !== "studying" : previous.status !== "กำลังศึกษา")
    || (previous.enrollment_id && (
      previous.enrollment_status !== "กำลังศึกษา"
      || Number(previous.classroom_id) !== Number(classroomId)
      || Number(previous.student_number) !== student.studentNumber
    ))
  )) throw new Error("SETUP_IMPORT_REQUIRES_LIFECYCLE_OR_CLASSROOM_WORKFLOW");

  await connection.execute(
    `INSERT INTO students
      (student_code, citizen_id, prefix, firstname, lastname, class_level, room, advisor_id, status, deleted_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 'กำลังศึกษา', NULL)
     ON DUPLICATE KEY UPDATE
      prefix = VALUES(prefix),
      firstname = VALUES(firstname),
      lastname = VALUES(lastname),
      class_level = VALUES(class_level),
      room = VALUES(room),
      advisor_id = VALUES(advisor_id),
      status = 'กำลังศึกษา',
      deleted_at = NULL`,
    [
      student.studentCode,
      student.prefix,
      student.firstname,
      student.lastname,
      student.classInfo.classLevel,
      student.classInfo.room,
      student.advisorUserId,
    ],
  );

  const [studentRows] = await connection.execute(
    "SELECT id FROM students WHERE student_code = ? LIMIT 1",
    [student.studentCode],
  );
  const studentId = studentRows[0].id;

  const [conflictingNumbers] = await connection.execute(
    `SELECT id FROM student_enrollments
     WHERE classroom_id = ?
      AND student_number = ?
      AND student_id <> ? AND status='กำลังศึกษา' FOR UPDATE`,
    [classroomId, student.studentNumber, studentId],
  );
  if (conflictingNumbers.length) throw new Error("DUPLICATE_STUDENT_NUMBER");

  await connection.execute(
    `INSERT INTO student_enrollments
      (student_id, academic_year_id, classroom_id, student_number, status, enrolled_at)
     VALUES (?, ?, ?, ?, 'กำลังศึกษา', '2026-05-16')
     ON DUPLICATE KEY UPDATE
      classroom_id = VALUES(classroom_id),
      student_number = VALUES(student_number),
      status = 'กำลังศึกษา',
      exited_at = NULL`,
    [studentId, DEFAULT_YEAR_ID, classroomId, student.studentNumber],
  );
}

async function main() {
  const staffRows = readCsv(STAFF_FILE);
  const studentRows = readCsv(STUDENT_FILE);
  const issues = validateRows(staffRows, studentRows);

  const teacherUsers = staffRows.map((row, index) => ({
    assignment: row["ที่ปรึกษาชั้น"],
    username: teacherUsername(index),
    employeeCode: teacherUsername(index).toUpperCase(),
    passwordHash: "change-me",
    prefix: row["คำนำหน้า"],
    firstname: row["ชื่อ"],
    lastname: row["นามสกุล"],
    role: roleForAssignment(row["ที่ปรึกษาชั้น"]),
    positionName: row["ที่ปรึกษาชั้น"],
  }));
  const classLabels = new Set([
    ...studentRows.map((row) => row["ชั้นเรียน"]),
    ...staffRows
      .map((row) => row["ที่ปรึกษาชั้น"])
      .filter((assignment) => parseClassLabel(assignment)),
  ]);

  const summary = {
    dryRun,
    staffOnly,
    staffCount: staffRows.length,
    studentCount: staffOnly ? 0 : studentRows.length,
    classroomCount: classLabels.size,
    usernamePreview: teacherUsers.slice(0, 5).map((teacher) => ({
      username: teacher.username,
      role: teacher.role,
      assignment: teacher.assignment,
    })),
    issueCount: issues.length,
    issues: issues.slice(0, 20),
  };

  if (dryRun || issues.length > 0) {
    console.log(JSON.stringify(summary, null, 2));
    process.exit(issues.length > 0 ? 1 : 0);
  }

  const databaseUrl = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(databaseUrl);
  const connection = await mysql.createConnection({
    uri: databaseUrl.toString(),
    ssl,
  });

  const classIdByName = new Map();
  const advisorUserIdByClass = new Map();

  try {
    await connection.beginTransaction();

    for (const classLabel of classLabels) {
      const classInfo = parseClassLabel(classLabel);

      if (!classInfo) {
        continue;
      }

      const classroomId = await upsertClassroom(connection, classInfo);
      classIdByName.set(classInfo.name, classroomId);
    }

    for (const teacher of teacherUsers) {
      const userId = await upsertUser(connection, teacher);
      await upsertTeacher(connection, { ...teacher, userId });

      const classInfo = parseClassLabel(teacher.assignment);

      if (classInfo) {
        const classroomId = classIdByName.get(classInfo.name);
        await upsertAdvisor(connection, classroomId, userId);

        if (!advisorUserIdByClass.has(classInfo.name)) {
          advisorUserIdByClass.set(classInfo.name, userId);
        }
      }
    }

    for (const row of staffOnly ? [] : studentRows) {
      const classInfo = parseClassLabel(row["ชั้นเรียน"]);
      const classroomId = classIdByName.get(classInfo.name);
      const advisorUserId = advisorUserIdByClass.get(classInfo.name) || 1;

      await upsertStudent(
        connection,
        {
          studentCode: row["รหัสนักเรียน"],
          prefix: row["คำนำหน้า"],
          firstname: row["ชื่อ"],
          lastname: row["นามสกุล"],
          classInfo,
          studentNumber: Number(row["เลขที่"]),
          advisorUserId,
        },
        classroomId,
      );
    }

    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id, action, entity_table, new_values)
       VALUES (NULL, 'import_school_data', 'students', JSON_OBJECT('staff_count', ?, 'student_count', ?))`,
      [staffRows.length, studentRows.length],
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }

  console.log(JSON.stringify({ ...summary, imported: true }, null, 2));
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        imported: false,
        code: error.code,
        message: error.message,
        sqlMessage: error.sqlMessage,
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
