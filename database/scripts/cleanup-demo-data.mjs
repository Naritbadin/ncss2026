import fs from "node:fs";
import mysql from "mysql2/promise";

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

async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL);
  const ssl = sslConfig(databaseUrl);
  const connection = await mysql.createConnection({
    uri: databaseUrl.toString(),
    ssl,
  });

  const demoStudentCodes = ["10001", "10002", "10003"];
  const demoUsernames = ["teacher.demo", "admin.demo"];

  try {
    await connection.beginTransaction();

    const [demoStudents] = await connection.query(
      "SELECT id FROM students WHERE student_code IN (?, ?, ?)",
      demoStudentCodes,
    );
    const demoStudentIds = demoStudents.map((row) => row.id);

    const [demoUsers] = await connection.query(
      "SELECT id FROM users WHERE username IN (?, ?)",
      demoUsernames,
    );
    const demoUserIds = demoUsers.map((row) => row.id);

    if (demoStudentIds.length > 0) {
      await connection.query(
        "DELETE FROM student_attendance_records WHERE student_id IN (?)",
        [demoStudentIds],
      );
      await connection.query(
        "DELETE FROM student_attendance WHERE student_id IN (?)",
        [demoStudentIds],
      );
      await connection.query(
        "DELETE FROM student_enrollment_history WHERE student_id IN (?)",
        [demoStudentIds],
      );
      await connection.query(
        "DELETE FROM student_enrollments WHERE student_id IN (?)",
        [demoStudentIds],
      );
      await connection.query("DELETE FROM students WHERE id IN (?)", [
        demoStudentIds,
      ]);
    }

    await connection.query(
      `DELETE sas
       FROM student_attendance_sessions sas
       LEFT JOIN student_attendance_records sar ON sar.session_id = sas.id
       WHERE sar.id IS NULL`,
    );

    if (demoUserIds.length > 0) {
      await connection.query(
        "UPDATE teacher_attendance SET verified_by_admin_id = NULL WHERE verified_by_admin_id IN (?)",
        [demoUserIds],
      );
      await connection.query(
        "DELETE FROM teacher_attendance WHERE teacher_id IN (?)",
        [demoUserIds],
      );
      await connection.query(
        "DELETE FROM classroom_advisors WHERE teacher_user_id IN (?)",
        [demoUserIds],
      );
      await connection.query("DELETE FROM teachers WHERE user_id IN (?)", [
        demoUserIds,
      ]);
      await connection.query("DELETE FROM audit_logs WHERE actor_user_id IN (?)", [
        demoUserIds,
      ]);
      await connection.query("DELETE FROM users WHERE id IN (?)", [demoUserIds]);
    }

    await connection.query(
      "DELETE FROM audit_logs WHERE action IN ('submit_homeroom_attendance', 'import_school_data')",
    );

    await connection.commit();

    console.log(
      JSON.stringify(
        {
          cleaned: true,
          demoStudentsRemoved: demoStudentIds.length,
          demoUsersRemoved: demoUserIds.length,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        cleaned: false,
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
