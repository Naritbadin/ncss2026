import type { RowDataPacket } from "mysql2";

import { createSdqRoundAction, updateSdqRoundStatusAction } from "@/actions/sdq";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type AcademicYearRow = RowDataPacket & {
  id: number;
  name: string;
};

type TermRow = RowDataPacket & {
  id: number;
  label: string;
};

type RoundRow = RowDataPacket & {
  id: number;
  name: string;
  starts_on: string;
  ends_on: string;
  status: string;
};

type AdminSdqRoundsPageProps = {
  searchParams?: Promise<{ error?: string }>;
};

const errorMessages: Record<string, string> = {
  busy: "มีผู้ใช้อื่นกำลังแก้ไขรอบประเมิน กรุณารอสักครู่แล้วลองอีกครั้ง",
  configuration: "ปีการศึกษา ภาคเรียน หรือช่วงวันที่ของรอบไม่สัมพันธ์กัน กรุณาตรวจสอบใหม่",
  dates: "วันที่ปิดรอบต้องไม่มาก่อนวันที่เปิดรอบ",
  invalid: "ข้อมูลรอบประเมินไม่ครบหรือไม่ถูกต้อง กรุณาตรวจสอบทุกช่อง",
  "not-found": "ไม่พบรอบประเมินที่ต้องการแก้ไข กรุณาโหลดหน้าใหม่",
  overlap: "มีรอบประเมินสถานะ open ที่ช่วงวันที่ซ้อนกันอยู่แล้ว",
};

export default async function AdminSdqRoundsPage({ searchParams }: AdminSdqRoundsPageProps) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const [[years], [terms], [rounds]] = await Promise.all([
    db.execute<AcademicYearRow[]>(`SELECT id, name FROM academic_years ORDER BY buddhist_year DESC`),
    db.execute<TermRow[]>(
      `SELECT t.id,CONCAT(ay.name,' - ภาคเรียนที่ ',t.term_no) label
       FROM terms t
       INNER JOIN academic_years ay ON ay.id=t.academic_year_id
       ORDER BY ay.buddhist_year DESC,t.term_no`,
    ),
    db.execute<RoundRow[]>(
      `SELECT id, name, DATE_FORMAT(starts_on, '%Y-%m-%d') starts_on, DATE_FORMAT(ends_on, '%Y-%m-%d') ends_on, status
       FROM sdq_rounds
       ORDER BY starts_on DESC, id DESC`,
    ),
  ]);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">Admin SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">จัดการรอบประเมิน</h1>
        <p className="mt-1 text-sm text-muted-foreground">เปิดรอบประเมินทุก 6 เดือน และปิดรอบเมื่อสิ้นสุดการเก็บข้อมูล</p>
      </section>

      {params?.error && errorMessages[params.error] ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm font-medium text-destructive">{errorMessages[params.error]}</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>สร้างรอบประเมิน</CardTitle></CardHeader>
        <CardContent>
          <InlineActionForm action={createSdqRoundAction} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="name">ชื่อรอบ</label>
              <Input id="name" name="name" placeholder="SDQ 2569 รอบที่ 1" required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="academicYearId">ปีการศึกษา</label>
              <Select id="academicYearId" name="academicYearId" required>
                {years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="termId">ภาคเรียน</label>
              <Select id="termId" name="termId">
                <option value="">ไม่ระบุ</option>
                {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="status">สถานะเริ่มต้น</label>
              <Select id="status" name="status">
                <option value="draft">draft</option>
                <option value="open">open</option>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="startsOn">วันที่เปิด</label>
              <Input id="startsOn" name="startsOn" required type="date" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="endsOn">วันที่ปิด</label>
              <Input id="endsOn" name="endsOn" required type="date" />
            </div>
            <div className="md:col-span-2">
              <SubmitButton pendingText="กำลังสร้าง">สร้างรอบประเมิน</SubmitButton>
            </div>
          </InlineActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>รอบประเมินทั้งหมด</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 lg:hidden">
            {rounds.map((round) => (
              <article className="space-y-3 rounded-md border bg-white p-4" key={round.id}>
                <div>
                  <h3 className="font-semibold">{round.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{round.starts_on} ถึง {round.ends_on}</p>
                  <p className="mt-2 text-sm font-medium">สถานะปัจจุบัน: {round.status}</p>
                </div>
                <InlineActionForm action={updateSdqRoundStatusAction} className="grid gap-2">
                  <input name="roundId" type="hidden" value={round.id} />
                  <Select name="status" defaultValue={round.status}>
                    <option value="draft">draft</option>
                    <option value="open">open</option>
                    <option value="closed">closed</option>
                    <option value="archived">archived</option>
                  </Select>
                  <SubmitButton pendingText="กำลังบันทึก" size="sm" variant="outline">บันทึกสถานะ</SubmitButton>
                </InlineActionForm>
              </article>
            ))}
          </div>
          <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ชื่อรอบ</TableHead>
                  <TableHead>ช่วงวันที่</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead>เปลี่ยนสถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rounds.map((round) => (
                  <TableRow key={round.id}>
                    <TableCell>{round.name}</TableCell>
                    <TableCell>{round.starts_on} ถึง {round.ends_on}</TableCell>
                    <TableCell>{round.status}</TableCell>
                    <TableCell>
                      <InlineActionForm
                        action={updateSdqRoundStatusAction}
                        className="flex flex-wrap gap-2"
                        feedbackClassName="w-full"
                      >
                        <input name="roundId" type="hidden" value={round.id} />
                        <Select name="status" defaultValue={round.status}>
                          <option value="draft">draft</option>
                          <option value="open">open</option>
                          <option value="closed">closed</option>
                          <option value="archived">archived</option>
                        </Select>
                        <SubmitButton pendingText="กำลังบันทึก" size="sm" variant="outline">บันทึก</SubmitButton>
                      </InlineActionForm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
