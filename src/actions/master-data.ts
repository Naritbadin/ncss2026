"use server";

import { revalidatePath } from "next/cache";
import type { ResultSetHeader } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeDateInput } from "@/lib/school-time";

const masterDataPath = "/admin/master-data";

function nullableText(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text || null;
}

function requiredText(value: FormDataEntryValue | null, field: string) {
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`INVALID_${field}`);
  return text;
}

function optionalId(value: FormDataEntryValue | null) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function requiredId(value: FormDataEntryValue | null, field: string) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error(`INVALID_${field}`);
  return id;
}

function requiredInt(value: FormDataEntryValue | null, field: string) {
  const number = Number(value);
  if (!Number.isInteger(number)) throw new Error(`INVALID_${field}`);
  return number;
}

function sortOrder(value: FormDataEntryValue | null) {
  const number = Number(value);
  return Number.isInteger(number) ? number : 100;
}

function checked(formData: FormData, name: string) {
  return formData.get(name) === "on";
}

function dateValue(value: FormDataEntryValue | null, field: string) {
  const text = String(value ?? "");
  const normalized = normalizeDateInput(text);
  if (!normalized) throw new Error(`INVALID_${field}`);
  return normalized;
}

async function audit(adminId: number, action: string, table: string, entityId: number | null, values: object) {
  await db.execute(
    `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
     VALUES(:adminId,:action,:tableName,:entityId,:values)`,
    { adminId, action, tableName: table, entityId, values: JSON.stringify(values) },
  );
}

export async function saveStaffDepartment(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"));
  const code = nullableText(formData.get("code"));
  const nameTh = requiredText(formData.get("nameTh"), "DEPARTMENT_NAME");
  const description = nullableText(formData.get("description"));
  const order = sortOrder(formData.get("sortOrder"));
  const isActive = checked(formData, "isActive");

  if (id) {
    await db.execute(
      `UPDATE staff_departments
       SET code=:code,name_th=:nameTh,description=:description,sort_order=:order,is_active=:isActive
       WHERE id=:id`,
      { id, code, nameTh, description, order, isActive },
    );
    await audit(admin.id, "update_staff_department", "staff_departments", id, { code, nameTh, isActive });
  } else {
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO staff_departments(code,name_th,description,sort_order,is_active)
       VALUES(:code,:nameTh,:description,:order,:isActive)`,
      { code, nameTh, description, order, isActive },
    );
    await audit(admin.id, "create_staff_department", "staff_departments", result.insertId, { code, nameTh, isActive });
  }

  revalidatePath(masterDataPath);
}

export async function saveStaffPosition(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"));
  const code = nullableText(formData.get("code"));
  const nameTh = requiredText(formData.get("nameTh"), "POSITION_NAME");
  const positionGroup = requiredText(formData.get("positionGroup"), "POSITION_GROUP");
  const order = sortOrder(formData.get("sortOrder"));
  const isActive = checked(formData, "isActive");
  const groups = ["executive", "teacher", "support", "temporary", "other"];
  if (!groups.includes(positionGroup)) throw new Error("INVALID_POSITION_GROUP");

  if (id) {
    await db.execute(
      `UPDATE staff_positions
       SET code=:code,name_th=:nameTh,position_group=:positionGroup,sort_order=:order,is_active=:isActive
       WHERE id=:id`,
      { id, code, nameTh, positionGroup, order, isActive },
    );
    await audit(admin.id, "update_staff_position", "staff_positions", id, { code, nameTh, positionGroup, isActive });
  } else {
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO staff_positions(code,name_th,position_group,sort_order,is_active)
       VALUES(:code,:nameTh,:positionGroup,:order,:isActive)`,
      { code, nameTh, positionGroup, order, isActive },
    );
    await audit(admin.id, "create_staff_position", "staff_positions", result.insertId, { code, nameTh, positionGroup, isActive });
  }

  revalidatePath(masterDataPath);
}

export async function saveAcademicYear(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"));
  const buddhistYear = requiredInt(formData.get("buddhistYear"), "BUDDHIST_YEAR");
  const name = requiredText(formData.get("name"), "ACADEMIC_YEAR_NAME");
  const startsOn = dateValue(formData.get("startsOn"), "STARTS_ON");
  const endsOn = dateValue(formData.get("endsOn"), "ENDS_ON");
  const isActive = checked(formData, "isActive");
  if (endsOn < startsOn) throw new Error("INVALID_ACADEMIC_YEAR_RANGE");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (isActive) {
      await connection.execute(`UPDATE academic_years SET is_active=FALSE`);
    }

    if (id) {
      await connection.execute(
        `UPDATE academic_years
         SET buddhist_year=:buddhistYear,name=:name,starts_on=:startsOn,ends_on=:endsOn,is_active=:isActive
         WHERE id=:id`,
        { id, buddhistYear, name, startsOn, endsOn, isActive },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'update_academic_year','academic_years',:id,:values)`,
        { adminId: admin.id, id, values: JSON.stringify({ buddhistYear, name, startsOn, endsOn, isActive }) },
      );
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active)
         VALUES(:buddhistYear,:name,:startsOn,:endsOn,:isActive)`,
        { buddhistYear, name, startsOn, endsOn, isActive },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'create_academic_year','academic_years',:id,:values)`,
        { adminId: admin.id, id: result.insertId, values: JSON.stringify({ buddhistYear, name, startsOn, endsOn, isActive }) },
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

export async function saveTerm(formData: FormData) {
  const admin = await requireRole(["admin"]);
  const id = optionalId(formData.get("id"));
  const academicYearId = requiredId(formData.get("academicYearId"), "ACADEMIC_YEAR");
  const termNo = requiredInt(formData.get("termNo"), "TERM_NO");
  const startsOn = dateValue(formData.get("startsOn"), "TERM_STARTS_ON");
  const endsOn = dateValue(formData.get("endsOn"), "TERM_ENDS_ON");
  const isActive = checked(formData, "isActive");
  if (![1, 2, 3].includes(termNo) || endsOn < startsOn) throw new Error("INVALID_TERM");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (isActive) {
      await connection.execute(`UPDATE terms SET is_active=FALSE WHERE academic_year_id=:academicYearId`, { academicYearId });
    }
    if (id) {
      await connection.execute(
        `UPDATE terms
         SET academic_year_id=:academicYearId,term_no=:termNo,starts_on=:startsOn,ends_on=:endsOn,is_active=:isActive
         WHERE id=:id`,
        { id, academicYearId, termNo, startsOn, endsOn, isActive },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'update_term','terms',:id,:values)`,
        { adminId: admin.id, id, values: JSON.stringify({ academicYearId, termNo, startsOn, endsOn, isActive }) },
      );
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO terms(academic_year_id,term_no,starts_on,ends_on,is_active)
         VALUES(:academicYearId,:termNo,:startsOn,:endsOn,:isActive)`,
        { academicYearId, termNo, startsOn, endsOn, isActive },
      );
      await connection.execute(
        `INSERT INTO audit_logs(actor_user_id,action,entity_table,entity_id,new_values)
         VALUES(:adminId,'create_term','terms',:id,:values)`,
        { adminId: admin.id, id: result.insertId, values: JSON.stringify({ academicYearId, termNo, startsOn, endsOn, isActive }) },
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
  const id = optionalId(formData.get("id"));
  const academicYearId = requiredId(formData.get("academicYearId"), "ACADEMIC_YEAR");
  const classLevel = requiredText(formData.get("classLevel"), "CLASS_LEVEL");
  const room = requiredInt(formData.get("room"), "ROOM");
  const name = requiredText(formData.get("name"), "CLASSROOM_NAME");

  if (room <= 0) throw new Error("INVALID_ROOM");

  if (id) {
    await db.execute(
      `UPDATE classrooms
       SET academic_year_id=:academicYearId,class_level=:classLevel,room=:room,name=:name
       WHERE id=:id`,
      { id, academicYearId, classLevel, room, name },
    );
    await audit(admin.id, "update_classroom", "classrooms", id, { academicYearId, classLevel, room, name });
  } else {
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO classrooms(academic_year_id,class_level,room,name)
       VALUES(:academicYearId,:classLevel,:room,:name)`,
      { academicYearId, classLevel, room, name },
    );
    await audit(admin.id, "create_classroom", "classrooms", result.insertId, { academicYearId, classLevel, room, name });
  }

  revalidatePath(masterDataPath);
  revalidatePath("/homeroom");
  revalidatePath("/reports/attendance");
}
