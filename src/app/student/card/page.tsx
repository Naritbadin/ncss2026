import Image from "next/image";
import type { RowDataPacket } from "mysql2";
import { ShieldCheck } from "lucide-react";

import { StudentCardDownloadButton } from "@/components/student-card-download-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSchoolProfile } from "@/lib/school-profile";
import { bangkokNow } from "@/lib/school-time";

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

function shortThaiDate(value: string | null) {
  if (!value) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "-";
  const year = Number(match[1]);
  const buddhistYear = year >= 2400 ? year : year + 543;
  return `${match[3]}/${match[2]}/${String(buddhistYear).slice(-2)}`;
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
  const school = await getSchoolProfile();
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
  const code = student?.student_code ?? currentStudent.username;
  const photoCode = encodeURIComponent(code.trim().toLowerCase());
  const photoSrc = `/profile-images/students/${photoCode}.jpg`;
  const englishFullname = student ? englishName(student) : "-";
  const issueDate = shortThaiDate(bangkokNow().date);
  const birthDate = shortThaiDate(student?.birth_date ?? null);

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">บัตรนักเรียนดิจิทัล</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal">บัตรประจำตัวนักเรียน</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            แสดงบัตรประจำตัวนักเรียนแบบแนวนอน และบันทึกเป็นภาพลงเครื่องได้
          </p>
        </div>
        <StudentCardDownloadButton
          birthDate={birthDate}
          bloodType={student?.blood_type ?? "-"}
          citizenId={student?.citizen_id ?? "-"}
          classroom={classroomText || "-"}
          englishName={englishFullname}
          fullname={fullname || "-"}
          issueDate={issueDate}
          photoSrc={photoSrc}
          schoolNameEn={school.nameEn}
          schoolNameTh={school.nameTh}
          studentCode={code}
          studentNumber={student?.student_number ? String(student.student_number) : "-"}
        />
      </section>

      <div className="mx-auto w-full max-w-5xl">
        <section
          aria-label="บัตรประจำตัวนักเรียน"
          className="relative aspect-[120/76] w-full overflow-hidden rounded-2xl border border-[#f36b16] bg-[#fff4e9] text-[#241514] shadow-sm [container-type:inline-size]"
          id="student-digital-card"
        >
          <Image
            alt=""
            className="object-cover opacity-15"
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
            src="/bg-login.jpg"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,250,243,0.66),rgba(255,239,222,0.92))]" />
          <div className="absolute inset-x-0 top-0 h-[25%] bg-[linear-gradient(90deg,#f36b16_0%,#ef8b30_54%,#d65b9a_100%)]" />
          <div className="absolute right-[3%] top-0 h-[21%] w-[52%] rounded-bl-[4rem] bg-white/16 ring-1 ring-inset ring-white/70" />
          <div className="absolute inset-x-0 bottom-0 h-[22%] bg-[#ff7a14]" />
          <div className="absolute bottom-[12%] left-0 h-[17%] w-[72%] rounded-tr-full bg-[#ff9a32]" />

          <div className="absolute left-[8%] top-[4.5%] z-10 flex w-[68%] items-center gap-[3%] text-white">
            <div className="relative h-[12cqw] w-[12cqw] max-h-28 max-w-28 shrink-0 rounded-full bg-white p-[1.1%] shadow-sm">
              <Image
                alt={`ตรา${school.nameTh}`}
                className="object-contain"
                fill
                sizes="112px"
                src="/ncss-logo.png"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-nowrap text-[clamp(0.78rem,4.45cqw,2.05rem)] font-semibold leading-none">{school.nameTh}</p>
              <div className="mt-[1%] h-px w-[72%] bg-white/95" />
              <p className="mt-[1.2%] text-nowrap text-[clamp(0.5rem,2.15cqw,1.08rem)] font-medium leading-none text-white/92">{school.nameEn}</p>
            </div>
          </div>

          <div className="absolute left-[5%] top-[28%] z-10 h-[44%] w-[24%] overflow-hidden rounded-md border-2 border-white bg-white shadow-sm">
            <Image
              alt={`รูปภาพ ${fullname || code}`}
              className="object-cover object-top"
              fill
              priority
              sizes="(max-width: 640px) 24vw, 240px"
              src={photoSrc}
              unoptimized
            />
          </div>

          <div className="absolute left-[31%] top-[27%] z-10 w-[62%] space-y-[2.3%] text-[clamp(0.56rem,1.55cqw,0.96rem)] leading-tight">
            <div>
              <p><span className="font-semibold">ชื่อ - สกุล :</span> <span className="font-semibold">{fullname || "-"}</span></p>
              <p className="text-[0.78em]">Name / Last Name&nbsp;&nbsp; {englishFullname}</p>
            </div>
            <div>
              <p><span className="font-semibold">เลขประจำตัวประชาชน :</span> {student?.citizen_id ?? "-"}</p>
              <p className="text-[0.78em]">ID Card Number</p>
            </div>
            <div>
              <p><span className="font-semibold">ระดับชั้น :</span> {classroomText || "-"}</p>
              <p className="text-[0.78em]">Class Level</p>
            </div>
            <div className="grid grid-cols-2 gap-[4%]">
              <div>
                <p><span className="font-semibold">วันออกบัตร :</span> {issueDate}</p>
                <p className="text-[0.78em]">Date of Issue</p>
              </div>
              <div>
                <p><span className="font-semibold">วันเดือนปีเกิด :</span> {birthDate}</p>
                <p className="text-[0.78em]">Date of Birth</p>
              </div>
            </div>
          </div>

          <div className="absolute bottom-[4.5%] left-[6%] z-10 text-center text-white">
            <p className="text-[clamp(0.56rem,1.35cqw,0.84rem)] font-medium leading-none">เลขประจำตัวนักเรียน</p>
            <p className="mt-[7%] text-[clamp(0.76rem,1.9cqw,1.2rem)] font-semibold leading-none tabular-nums">{code}</p>
          </div>
          <div className="absolute bottom-[2%] left-[41%] z-10 flex h-[17%] w-[31%] items-end justify-center gap-[1.1%] rounded-sm bg-white px-[4%] pb-[2.2%] pt-[1.4%]">
            {barcodeBars(code)}
          </div>
          <div className="absolute bottom-[4.8%] right-[6%] z-10 text-right text-[clamp(0.56rem,1.35cqw,0.84rem)] font-semibold leading-tight text-[#5e0006]">
            <p>เลขที่ {student?.student_number ?? "-"}</p>
            <p>หมู่เลือด {student?.blood_type ?? "-"}</p>
          </div>
        </section>
      </div>

      <Card className="mx-auto max-w-5xl border-brand-border bg-brand-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-5 w-5 text-brand" aria-hidden="true" />
            ข้อมูลบัตร
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-3">
          <Detail label="รหัสนักเรียน" value={code} />
          <Detail label="ห้องเรียน" value={classroomText || "-"} />
          <Detail label="ปีการศึกษา" value={student?.academic_year_name ?? "-"} />
        </CardContent>
      </Card>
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
