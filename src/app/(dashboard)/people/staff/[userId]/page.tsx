import type { RowDataPacket } from "mysql2";
import { BriefcaseBusiness, Hash, Phone, UserRound } from "lucide-react";

import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Props = { params: Promise<{ userId: string }> };

export default async function StaffBasicProfilePage({ params }: Props) {
  await requireRole(["admin", "teacher"]);
  const { userId } = await params;
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,
     COALESCE(t.employee_code,u.username) employee_code,
     COALESCE(t.position_name,'บุคลากร') position_name,t.phone_number,t.employment_status
     FROM users u LEFT JOIN teachers t ON t.user_id=u.id
     WHERE u.id=:id AND u.role IN ('teacher','admin') AND u.deleted_at IS NULL LIMIT 1`,
    { id: Number(userId) },
  );
  const person = rows[0];
  if (!person) return <p>ไม่พบข้อมูลบุคลากร</p>;
  const fullname = `${person.prefix ?? ""}${person.firstname} ${person.lastname}`;

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">ข้อมูลบุคลากร</p>
        <h2 className="mt-1 text-2xl font-semibold">ข้อมูลพื้นฐานส่วนบุคคล</h2>
      </section>
      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          <ProfilePhoto code={person.employee_code} name={fullname} personType="staff" size="lg" fit="contain" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold">{fullname}</h3>
            <p className="mt-1 text-muted-foreground">{person.position_name}</p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <Info icon={Hash} label="รหัสบุคลากร" value={person.employee_code} />
              <Info icon={UserRound} label="ชื่อผู้ใช้" value={person.username} />
              <Info icon={BriefcaseBusiness} label="สถานะ" value={person.employment_status ?? "ปฏิบัติงาน"} />
              <Info icon={Phone} label="เบอร์โทรศัพท์" value={person.phone_number ?? "-"} />
            </dl>
          </div>
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">หน้านี้แสดงเฉพาะข้อมูลพื้นฐานสำหรับการติดต่อและยืนยันตัวตน</p>
    </div>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return <div className="flex gap-3 rounded-md border p-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-0.5 font-medium">{value}</dd></div></div>;
}
