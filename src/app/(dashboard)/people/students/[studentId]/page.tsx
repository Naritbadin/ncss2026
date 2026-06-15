import type { RowDataPacket } from "mysql2";
import { CalendarDays, Droplets, GraduationCap, Hash, UserRound } from "lucide-react";

import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatThaiDate } from "@/lib/school-time";

type Props = { params: Promise<{ studentId: string }> };

export default async function StudentBasicProfilePage({ params }: Props) {
  await requireRole(["admin", "teacher"]);
  const { studentId } = await params;
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,s.gender,
     DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.blood_type,s.status,
     c.name classroom_name,se.student_number
     FROM students s INNER JOIN student_enrollments se ON se.student_id=s.id
     INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.id=:id AND s.deleted_at IS NULL LIMIT 1`,
    { id: Number(studentId) },
  );
  const student = rows[0];
  if (!student) return <p>ไม่พบข้อมูลนักเรียน</p>;
  const fullname = `${student.prefix}${student.firstname} ${student.lastname}`;
  const gender = student.gender === "M" ? "ชาย" : student.gender === "F" ? "หญิง" : "-";

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">ข้อมูลนักเรียน</p>
        <h2 className="mt-1 text-2xl font-semibold">ข้อมูลพื้นฐานส่วนบุคคล</h2>
      </section>
      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          <ProfilePhoto code={student.student_code} name={fullname} personType="students" size="lg" fit="contain" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold">{fullname}</h3>
            <p className="mt-1 text-muted-foreground">ห้อง {student.classroom_name} · เลขที่ {student.student_number ?? "-"}</p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <Info icon={Hash} label="รหัสนักเรียน" value={student.student_code} />
              <Info icon={GraduationCap} label="สถานะนักเรียน" value={student.status ?? "กำลังศึกษา"} />
              <Info icon={UserRound} label="เพศ" value={gender} />
              <Info icon={CalendarDays} label="วันเกิด" value={student.birth_date ? formatThaiDate(student.birth_date) : "-"} />
              <Info icon={Droplets} label="กรุ๊ปเลือด" value={student.blood_type ?? "-"} />
            </dl>
          </div>
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">หน้านี้แสดงเฉพาะข้อมูลพื้นฐานสำหรับการยืนยันตัวตน</p>
    </div>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return <div className="flex gap-3 rounded-md border p-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-0.5 font-medium">{value}</dd></div></div>;
}
