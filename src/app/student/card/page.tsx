import Image from "next/image";
import type { RowDataPacket } from "mysql2";
import { CalendarDays, GraduationCap, Hash, IdCard, ShieldCheck, UserRound } from "lucide-react";

import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatThaiDate } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type StudentCardRow = RowDataPacket & {
  student_code: string;
  citizen_id: string | null;
  prefix: string | null;
  firstname: string;
  lastname: string;
  nickname: string | null;
  prefix_en: string | null;
  firstname_en: string | null;
  lastname_en: string | null;
  birth_date: string | null;
  blood_type: string | null;
  class_level: string | null;
  room: number | null;
  classroom_name: string | null;
  student_number: number | null;
  academic_year_name: string | null;
  status_label: string | null;
};

function compactDate(value: string | null) {
  if (!value) return "-";
  return formatThaiDate(value);
}

function englishName(student: StudentCardRow) {
  const parts = [student.prefix_en, student.firstname_en, student.lastname_en]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean);
  return parts.length ? parts.join(" ") : "-";
}

function barcodeBars(value: string) {
  return value
    .padEnd(12, "0")
    .slice(0, 18)
    .split("")
    .map((char, index) => {
      const width = (char.charCodeAt(0) + index) % 3 === 0 ? "w-1.5" : "w-0.5";
      const height = (char.charCodeAt(0) + index) % 4 === 0 ? "h-9" : "h-7";
      return <span aria-hidden="true" className={`${height} ${width} rounded-full bg-foreground`} key={`${char}-${index}`} />;
    });
}

export default async function StudentDigitalCardPage() {
  const currentStudent = await requireStudentReady();
  const [rows] = await db.execute<StudentCardRow[]>(
    `SELECT s.student_code,s.citizen_id,s.prefix,s.firstname,s.lastname,s.nickname,
            s.prefix_en,s.firstname_en,s.lastname_en,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,
            s.blood_type,s.class_level,s.room,c.name classroom_name,se.student_number,
            ay.name academic_year_name,COALESCE(rss.name_th,s.status) status_label
     FROM students s
     LEFT JOIN academic_years ay ON ay.is_active = TRUE
     LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.academic_year_id = ay.id
     LEFT JOIN classrooms c ON c.id = se.classroom_id
     LEFT JOIN ref_student_statuses rss ON rss.code = s.current_status_code
     WHERE s.id = :studentId
      AND s.deleted_at IS NULL
     LIMIT 1`,
    { studentId: currentStudent.studentId },
  );
  const student = rows[0];
  const fullname = `${student?.prefix ?? ""}${student?.firstname ?? ""} ${student?.lastname ?? ""}`.trim();
  const classroomText = student?.classroom_name ?? [student?.class_level, student?.room].filter(Boolean).join("/");

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">บัตรนักเรียนดิจิทัล</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">บัตรประจำตัวนักเรียน</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          ใช้แสดงข้อมูลประจำตัวนักเรียนจากฐานข้อมูลปัจจุบันของโรงเรียน
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_380px]">
        <section aria-label="บัตรประจำตัวนักเรียน" className="overflow-hidden rounded-lg border bg-white shadow-sm">
          <div className="bg-[#8f120b] px-5 py-4 text-white sm:px-7">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-white p-2">
                  <Image alt="ตราโรงเรียนนาจานศึกษา" className="h-full w-full object-contain" height={56} src="/ncss-logo.png" width={56} />
                </span>
                <div>
                  <p className="text-base font-semibold">โรงเรียนนาจานศึกษา</p>
                  <p className="text-xs text-white/80">NAJAN SUKSA SCHOOL</p>
                </div>
              </div>
              <div className="hidden rounded-md border border-white/30 px-3 py-2 text-right sm:block">
                <p className="text-xs text-white/75">STUDENT ID</p>
                <p className="font-semibold tabular-nums">{student?.student_code ?? currentStudent.username}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 p-5 sm:grid-cols-[180px_1fr] sm:p-7">
            <div className="space-y-3">
              <ProfilePhoto
                code={student?.student_code ?? currentStudent.username}
                fit="cover"
                name={fullname || currentStudent.username}
                personType="students"
                priority
                size="lg"
              />
              <div className="rounded-md border bg-surface-strong px-3 py-2 text-center">
                <p className="text-xs text-muted-foreground">เลขที่</p>
                <p className="text-xl font-semibold tabular-nums">{student?.student_number ?? "-"}</p>
              </div>
            </div>

            <div className="min-w-0 space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={student?.status_label ?? "กำลังศึกษา"} />
                  <span className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    ปีการศึกษา {student?.academic_year_name ?? "-"}
                  </span>
                </div>
                <h2 className="mt-3 text-2xl font-semibold tracking-normal">{fullname || "-"}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{englishName(student)}</p>
                {student?.nickname ? <p className="mt-1 text-sm text-muted-foreground">ชื่อเล่น {student.nickname}</p> : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <CardFact icon={Hash} label="รหัสนักเรียน" value={student?.student_code ?? currentStudent.username} />
                <CardFact icon={GraduationCap} label="ชั้น / ห้อง" value={classroomText || "-"} />
                <CardFact icon={CalendarDays} label="วันเดือนปีเกิด" value={compactDate(student?.birth_date ?? null)} />
                <CardFact icon={IdCard} label="เลขประจำตัวประชาชน" value={student?.citizen_id ?? "-"} />
              </div>

              <div className="flex flex-col gap-3 rounded-md border bg-surface-strong p-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">DIGITAL STUDENT CARD</p>
                  <div className="mt-2 flex items-end gap-1">{barcodeBars(student?.student_code ?? currentStudent.username)}</div>
                </div>
                <div className="text-sm text-muted-foreground">
                  <p>หมู่เลือด: <span className="font-medium text-foreground">{student?.blood_type ?? "-"}</span></p>
                  <p>ออกโดยระบบสารสนเทศโรงเรียน</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-brand" aria-hidden="true" />
                สถานะบัตร
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Detail label="ชื่อ-สกุล" value={fullname} />
              <Detail label="รหัสนักเรียน" value={student?.student_code ?? currentStudent.username} />
              <Detail label="ห้องเรียน" value={classroomText || "-"} />
              <Detail label="ปีการศึกษา" value={student?.academic_year_name ?? "-"} />
              <Detail label="สถานะ" value={student?.status_label ?? "กำลังศึกษา"} />
            </CardContent>
          </Card>

          <Card className="border-brand-border bg-brand-soft">
            <CardContent className="flex gap-3 p-4">
              <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              <p className="text-sm text-brand-foreground">
                ข้อมูลบนบัตรดึงจากฐานข้อมูลปัจจุบัน หากพบข้อมูลไม่ถูกต้องให้แก้ไขที่หน้าโปรไฟล์หรือติดต่อครูที่ปรึกษา
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function CardFact({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-md border bg-white px-3 py-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1 font-medium">{value || "-"}</p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b pb-3 last:border-b-0 last:pb-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-right text-sm font-medium">{value || "-"}</p>
    </div>
  );
}
