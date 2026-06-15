import type { RowDataPacket } from "mysql2";

import { updateTeacherAttendanceAdmin } from "@/actions/attendance";
import { updateTeacherProfileAdmin } from "@/actions/people";
import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";

type Props={params:Promise<{userId:string}>;searchParams?:Promise<{month?:string}>};
type History=RowDataPacket&{id:number;attendance_date:string;time_in:string|null;time_out:string|null;status:string;admin_note:string|null};

export default async function StaffPersonPage({params,searchParams}:Props){
  const viewer=await requireRole(["admin","teacher","executive"]);const {userId}=await params;const query=await searchParams;const id=Number(userId);
  if(viewer.role==="teacher"&&viewer.id!==id)return <p>ไม่มีสิทธิ์ดูข้อมูลนี้</p>;
  const month=/^\d{4}-\d{2}$/.test(query?.month??"")?String(query?.month):bangkokNow().date.slice(0,7);
  const [people]=await db.execute<RowDataPacket[]>(`SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,COALESCE(t.employee_code,u.username) employee_code,COALESCE(t.position_name,'บุคลากร') position_name,t.phone_number FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.id=:id AND u.role IN ('teacher','admin') AND u.deleted_at IS NULL LIMIT 1`,{id});const person=people[0];if(!person)return <p>ไม่พบข้อมูลบุคลากร</p>;
  const [history]=await db.execute<History[]>(`SELECT id,DATE_FORMAT(attendance_date,'%Y-%m-%d') attendance_date,time_in,time_out,status,admin_note FROM teacher_attendance WHERE teacher_id=:id AND DATE_FORMAT(attendance_date,'%Y-%m')=:month ORDER BY attendance_date DESC`,{id,month});
  const count=(statuses:string[])=>history.filter(item=>statuses.includes(item.status)).length;
  return <div className="space-y-6">
    <section className="flex items-center gap-4"><ProfilePhoto code={person.employee_code} name={`${person.prefix??""}${person.firstname} ${person.lastname}`} personType="staff" size="lg" fit="contain"/><div><p className="text-sm font-medium text-[#39766b]">ประวัติบุคลากรรายบุคคล</p><h2 className="mt-1 text-2xl font-semibold">{person.prefix}{person.firstname} {person.lastname}</h2><p className="text-muted-foreground">{person.position_name} · {person.employee_code}</p></div></section>
    <form className="flex max-w-sm gap-2"><Input defaultValue={month} name="month" type="month"/><SubmitButton pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton></form>
    <div className="grid gap-3 sm:grid-cols-5">{[["บันทึก",history.length],["มาทำงาน",count(["มาปฏิบัติงาน"])],["สาย",count(["สาย"])],["ลา",count(["ลากิจ","ลาป่วย"])],["ขาด",count(["ขาด"])]].map(([label,value])=><Card key={String(label)}><CardContent className="p-4 sm:p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-semibold">{value}</p></CardContent></Card>)}</div>
    {viewer.role==="admin"?<Card><CardHeader><CardTitle>แก้ไขข้อมูลบุคลากร</CardTitle></CardHeader><CardContent><form action={updateTeacherProfileAdmin} className="grid gap-3 sm:grid-cols-3"><input name="userId" type="hidden" value={id}/><Input defaultValue={person.prefix??""} name="prefix" placeholder="คำนำหน้า"/><Input defaultValue={person.firstname} name="firstname" placeholder="ชื่อ" required/><Input defaultValue={person.lastname} name="lastname" placeholder="นามสกุล" required/><Input defaultValue={person.position_name??""} name="positionName" placeholder="ตำแหน่ง"/><Input defaultValue={person.phone_number??""} name="phoneNumber" placeholder="เบอร์โทร"/><Input name="reason" placeholder="เหตุผลที่แก้ไข" required/><SubmitButton className="sm:w-fit" pendingText="กำลังบันทึก">บันทึกข้อมูล</SubmitButton></form></CardContent></Card>:null}
    <Card><CardHeader><CardTitle>ประวัติการมาปฏิบัติงาน</CardTitle></CardHeader><CardContent><Table className="min-w-[900px]"><TableHeader><TableRow><TableHead>วันที่</TableHead><TableHead>เข้า</TableHead><TableHead>ออก</TableHead><TableHead>สถานะ</TableHead><TableHead>หมายเหตุ</TableHead>{viewer.role==="admin"?<TableHead>แก้ไข</TableHead>:null}</TableRow></TableHeader><TableBody>{history.map(item=><TableRow key={item.id}><TableCell>{formatThaiDate(item.attendance_date)}</TableCell><TableCell>{item.time_in??"-"}</TableCell><TableCell>{item.time_out??"-"}</TableCell><TableCell>{item.status}</TableCell><TableCell>{item.admin_note??"-"}</TableCell>{viewer.role==="admin"?<TableCell><form action={updateTeacherAttendanceAdmin} className="grid min-w-[560px] grid-cols-[105px_105px_145px_1fr_auto] gap-2"><input name="attendanceId" type="hidden" value={item.id}/><input name="teacherId" type="hidden" value={id}/><input name="attendanceDate" type="hidden" value={item.attendance_date}/><Input defaultValue={item.time_in?.slice(0,5)??""} name="timeIn" type="time"/><Input defaultValue={item.time_out?.slice(0,5)??""} name="timeOut" type="time"/><Select defaultValue={item.status} name="status"><option>มาปฏิบัติงาน</option><option>สาย</option><option>ลากิจ</option><option>ลาป่วย</option><option>ไปราชการ</option><option>ขาด</option></Select><Input name="reason" placeholder="เหตุผล" required/><SubmitButton pendingText="..." size="sm">บันทึก</SubmitButton></form></TableCell>:null}</TableRow>)}</TableBody></Table></CardContent></Card>
  </div>;
}
