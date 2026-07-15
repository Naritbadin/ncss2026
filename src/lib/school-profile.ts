import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";

export type SchoolProfile = {
  id: number;
  schoolCode: string | null;
  nameEn: string;
  nameTh: string;
};

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  id: 1,
  schoolCode: null,
  nameEn: "Najan Suksa School",
  nameTh: "โรงเรียนนาจานศึกษา",
};

type SchoolRow = RowDataPacket & {
  id: number;
  school_code: string | null;
  name_en: string | null;
  name_th: string;
};

export function schoolShortName(nameTh: string) {
  return nameTh.replace(/^โรงเรียน/, "").trim() || nameTh;
}

export async function getSchoolProfile(): Promise<SchoolProfile> {
  try {
    const [rows] = await db.execute<SchoolRow[]>(
      `SELECT id,school_code,name_th,name_en
       FROM schools
       ORDER BY id
       LIMIT 1`,
    );
    const school = rows[0];
    if (!school) return DEFAULT_SCHOOL_PROFILE;
    return {
      id: Number(school.id),
      schoolCode: school.school_code,
      nameEn: school.name_en?.trim() || DEFAULT_SCHOOL_PROFILE.nameEn,
      nameTh: school.name_th.trim() || DEFAULT_SCHOOL_PROFILE.nameTh,
    };
  } catch {
    return DEFAULT_SCHOOL_PROFILE;
  }
}
