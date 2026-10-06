"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";

import { requireRole } from "@/lib/auth";
import { isDateRangeWithin } from "@/lib/academic-calendar";
import { db } from "@/lib/db";
import { withTransaction } from "@/lib/db-transaction";
import {
  optionalDate,
  optionalInteger,
  optionalPositiveInteger,
  optionalText,
  requiredPositiveInteger,
  requiredText as validatedRequiredText,
} from "@/lib/form-validation";
import { canManageWorkGroups } from "@/lib/work-management";

const masterDataPath = "/admin/master-data";

function nullableText(value: FormDataEntryValue | null, field: string, maxLength: number) {
  return optionalText(value, field, maxLength);
}

function requiredText(value: FormDataEntryValue | null, field: string, maxLength: number) {
  return validatedRequiredText(value, field, maxLength);
}

function optionalId(value: FormDataEntryValue | null, field = "ID") {
  return optionalPositiveInteger(value, field);
}

function requiredId(value: FormDataEntryValue | null, field: string) {
  return requiredPositiveInteger(value, field);
}

function requiredInt(value: FormDataEntryValue | null, field: string, min: number, max: number) {
  const number = optionalInteger(value, field, { min, max });
  if (number === null) throw new Error(`INVALID_${field}`);
  return number;
}

function sortOrder(value: FormDataEntryValue | null) {
  return optionalInteger(value, "SORT_ORDER", { min: 0, max: 32_767 }) ?? 100;
}

function checked(formData: FormData, name: string) {
  return formData.get(name) === "on";
}

function dateValue(value: FormDataEntryValue | null, field: string) {
  const normalized = optionalDate(value, field);
  if (!normalized) throw new Error(`INVALID_${field}`);
  return normalized;
}

async function audit(
  connection: PoolConnection,
  adminId: number,
  action: string,
  table: string,
  entityId: number | null,
  values: object,
) {
  await connection.execute(
    `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
     VALUES(:adminId,:action,:tableName,:entityId,:values)`,
    { adminId, action, tableName: table, entityId, values: JSON.stringify(values) },
  );
}

export async function saveStaffDepartment(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"), "DEPARTMENT_ID");
  const code = nullableText(formData.get("code"), "DEPARTMENT_CODE", 30);
  const nameTh = requiredText(formData.get("nameTh"), "DEPARTMENT_NAME", 150);
  const description = nullableText(formData.get("description"), "DEPARTMENT_DESCRIPTION", 255);
  const order = sortOrder(formData.get("sortOrder"));
  const isActive = checked(formData, "isActive");

  await withTransaction(async (connection) => {
    if (id) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE staff_departments
         SET code=:code,name_th=:nameTh,description=:description,sort_order=:order,is_active=:isActive
         WHERE id=:id`,
        { id, code, nameTh, description, order, isActive },
      );
      if (result.affectedRows !== 1) throw new Error("STAFF_DEPARTMENT_NOT_FOUND");
      await audit(connection, admin.id, "update_staff_department", "staff_departments", id, { code, nameTh, isActive });
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO staff_departments(code,name_th,description,sort_order,is_active)
         VALUES(:code,:nameTh,:description,:order,:isActive)`,
        { code, nameTh, description, order, isActive },
      );
      await audit(connection, admin.id, "create_staff_department", "staff_departments", result.insertId, { code, nameTh, isActive });
    }
  });

}

export async function saveWorkGroup(formData: FormData) {
  const admin = await requireRole(["admin", "teacher", "executive", "trainee"]);
  if (!canManageWorkGroups(admin.role)) throw new Error("WORK_GROUP_ACCESS_DENIED");
  const id = optionalId(formData.get("id"), "WORK_GROUP_ID");
  const code = requiredText(formData.get("code"), "WORK_GROUP_CODE", 30).toUpperCase();
  const nameTh = requiredText(formData.get("nameTh"), "WORK_GROUP_NAME", 150);
  const description = nullableText(formData.get("description"), "WORK_GROUP_DESCRIPTION", 255);
  const order = sortOrder(formData.get("sortOrder"));
  const isActive = checked(formData, "isActive");

  await withTransaction(async (connection) => {
    if (id) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE work_groups
         SET code=:code,name_th=:nameTh,description=:description,sort_order=:order,is_active=:isActive
         WHERE id=:id`,
        { id, code, nameTh, description, order, isActive },
      );
      if (result.affectedRows !== 1) throw new Error("WORK_GROUP_NOT_FOUND");
      await audit(connection, admin.id, "update_work_group", "work_groups", id, {
        code,
        description,
        isActive,
        nameTh,
        sortOrder: order,
      });
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO work_groups(code,name_th,description,sort_order,is_active)
         VALUES(:code,:nameTh,:description,:order,:isActive)`,
        { code, nameTh, description, order, isActive },
      );
      await audit(connection, admin.id, "create_work_group", "work_groups", result.insertId, {
        code,
        description,
        isActive,
        nameTh,
        sortOrder: order,
      });
    }
  });

}

export async function saveStaffPosition(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"), "POSITION_ID");
  const code = nullableText(formData.get("code"), "POSITION_CODE", 30);
  const nameTh = requiredText(formData.get("nameTh"), "POSITION_NAME", 150);
  const positionGroup = requiredText(formData.get("positionGroup"), "POSITION_GROUP", 20);
  const order = sortOrder(formData.get("sortOrder"));
  const isActive = checked(formData, "isActive");
  const groups = ["executive", "teacher", "support", "temporary", "other"];
  if (!groups.includes(positionGroup)) throw new Error("INVALID_POSITION_GROUP");

  await withTransaction(async (connection) => {
    if (id) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE staff_positions
         SET code=:code,name_th=:nameTh,position_group=:positionGroup,sort_order=:order,is_active=:isActive
         WHERE id=:id`,
        { id, code, nameTh, positionGroup, order, isActive },
      );
      if (result.affectedRows !== 1) throw new Error("STAFF_POSITION_NOT_FOUND");
      await audit(connection, admin.id, "update_staff_position", "staff_positions", id, { code, nameTh, positionGroup, isActive });
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO staff_positions(code,name_th,position_group,sort_order,is_active)
         VALUES(:code,:nameTh,:positionGroup,:order,:isActive)`,
        { code, nameTh, positionGroup, order, isActive },
      );
      await audit(connection, admin.id, "create_staff_position", "staff_positions", result.insertId, { code, nameTh, positionGroup, isActive });
    }
  });

}

export async function saveAcademicYear(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"), "ACADEMIC_YEAR_ID");
  const buddhistYear = requiredInt(formData.get("buddhistYear"), "BUDDHIST_YEAR", 2400, 3000);
  const name = requiredText(formData.get("name"), "ACADEMIC_YEAR_NAME", 20);
  const startsOn = dateValue(formData.get("startsOn"), "STARTS_ON");
  const endsOn = dateValue(formData.get("endsOn"), "ENDS_ON");
  if (endsOn < startsOn) throw new Error("INVALID_ACADEMIC_YEAR_RANGE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (id) {
      const [existingRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id,is_active FROM academic_years WHERE id=:id FOR UPDATE`,
        { id },
      );
      if (!existingRows[0]) throw new Error("ACADEMIC_YEAR_NOT_FOUND");
      const [outsideTerms] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM terms
         WHERE academic_year_id=:id AND (starts_on<:startsOn OR ends_on>:endsOn)
         LIMIT 1`,
        { endsOn, id, startsOn },
      );
      if (outsideTerms[0]) throw new Error("TERM_OUTSIDE_ACADEMIC_YEAR");
      await connection.execute(
        `UPDATE academic_years
         SET buddhist_year=:buddhistYear,name=:name,starts_on=:startsOn,ends_on=:endsOn
         WHERE id=:id`,
        { id, buddhistYear, name, startsOn, endsOn },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'update_academic_year','academic_years',:id,:values)`,
        { adminId: admin.id, id, values: JSON.stringify({ buddhistYear, name, startsOn, endsOn }) },
      );
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active)
         VALUES(:buddhistYear,:name,:startsOn,:endsOn,FALSE)`,
        { buddhistYear, name, startsOn, endsOn },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'create_academic_year','academic_years',:id,:values)`,
        { adminId: admin.id, id: result.insertId, values: JSON.stringify({ buddhistYear, name, startsOn, endsOn, isActive: false }) },
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error instanceof Error && error.message === "TERM_OUTSIDE_ACADEMIC_YEAR") {
      return { ok: false, message: "ไม่สามารถย่อช่วงปีการศึกษาได้ เพราะมีภาคเรียนอยู่นอกช่วงวันที่ใหม่" };
    }
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath(masterDataPath);
}

export async function saveTerm(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"), "TERM_ID");
  const academicYearId = requiredId(formData.get("academicYearId"), "ACADEMIC_YEAR");
  const termNo = requiredInt(formData.get("termNo"), "TERM_NO", 1, 3);
  const startsOn = dateValue(formData.get("startsOn"), "TERM_STARTS_ON");
  const endsOn = dateValue(formData.get("endsOn"), "TERM_ENDS_ON");
  if (![1, 2, 3].includes(termNo) || endsOn < startsOn) throw new Error("INVALID_TERM");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [yearRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id,DATE_FORMAT(starts_on,'%Y-%m-%d') starts_on,
              DATE_FORMAT(ends_on,'%Y-%m-%d') ends_on
       FROM academic_years WHERE id=:academicYearId FOR UPDATE`,
      { academicYearId },
    );
    if (!yearRows[0]) throw new Error("ACADEMIC_YEAR_NOT_FOUND");
    if (!isDateRangeWithin(String(yearRows[0].starts_on), String(yearRows[0].ends_on), startsOn, endsOn)) {
      throw new Error("TERM_OUTSIDE_ACADEMIC_YEAR");
    }
    if (id) {
      const [existingRows] = await connection.execute<RowDataPacket[]>(
        `SELECT academic_year_id,is_active FROM terms WHERE id=:id FOR UPDATE`,
        { id },
      );
      if (!existingRows[0]) throw new Error("TERM_NOT_FOUND");
      if (Number(existingRows[0].is_active) === 1 && Number(existingRows[0].academic_year_id) !== academicYearId) {
        throw new Error("ACADEMIC_ACTIVATION_WORKFLOW_REQUIRED");
      }
      await connection.execute(
        `UPDATE terms
         SET academic_year_id=:academicYearId,term_no=:termNo,starts_on=:startsOn,ends_on=:endsOn
         WHERE id=:id`,
        { id, academicYearId, termNo, startsOn, endsOn },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'update_term','terms',:id,:values)`,
        { adminId: admin.id, id, values: JSON.stringify({ academicYearId, termNo, startsOn, endsOn }) },
      );
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO terms(academic_year_id,term_no,starts_on,ends_on,is_active)
         VALUES(:academicYearId,:termNo,:startsOn,:endsOn,FALSE)`,
        { academicYearId, termNo, startsOn, endsOn },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'create_term','terms',:id,:values)`,
        { adminId: admin.id, id: result.insertId, values: JSON.stringify({ academicYearId, termNo, startsOn, endsOn, isActive: false }) },
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  revalidatePath(masterDataPath);
}

export async function saveClassroom(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"), "CLASSROOM_ID");
  const academicYearId = requiredId(formData.get("academicYearId"), "ACADEMIC_YEAR");
  const classLevel = requiredText(formData.get("classLevel"), "CLASS_LEVEL", 10);
  const room = requiredInt(formData.get("room"), "ROOM", 1, 999);
  const name = requiredText(formData.get("name"), "CLASSROOM_NAME", 30);

  await withTransaction(async (connection) => {
    if (id) {
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE classrooms
         SET academic_year_id=:academicYearId,class_level=:classLevel,room=:room,name=:name
         WHERE id=:id`,
        { id, academicYearId, classLevel, room, name },
      );
      if (result.affectedRows !== 1) throw new Error("CLASSROOM_NOT_FOUND");
      await audit(connection, admin.id, "update_classroom", "classrooms", id, { academicYearId, classLevel, room, name });
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO classrooms(academic_year_id,class_level,room,name)
         VALUES(:academicYearId,:classLevel,:room,:name)`,
        { academicYearId, classLevel, room, name },
      );
      await audit(connection, admin.id, "create_classroom", "classrooms", result.insertId, { academicYearId, classLevel, room, name });
    }
  });

  revalidatePath(masterDataPath);
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}
