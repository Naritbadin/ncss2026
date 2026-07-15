import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ArrowLeft, History, Search } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";

type SearchParams = {
  page?: string;
  q?: string;
  type?: string;
};

type Props = { searchParams?: Promise<SearchParams> };

type HistoryRow = RowDataPacket & {
  actor_name: string | null;
  changed_on: string;
  entity_code: string;
  entity_name: string;
  event_id: number;
  history_type: "student" | "staff";
  new_status: string;
  old_status: string | null;
  reason: string | null;
};

const PAGE_SIZE = 25;

function queryText(value?: string) {
  return String(value ?? "").trim().slice(0, 80);
}

function historyType(value?: string) {
  return value === "student" || value === "staff" ? value : "";
}

function unionQuery() {
  return `
    SELECT ssh.id event_id,'student' history_type,s.student_code entity_code,
           CONCAT(COALESCE(s.prefix,''),s.firstname,' ',s.lastname) entity_name,
           ssh.old_status_code old_status,ssh.new_status_code new_status,
           DATE_FORMAT(ssh.changed_on,'%Y-%m-%d') changed_on,ssh.reason,
           CONCAT(COALESCE(actor.prefix,''),actor.firstname,' ',actor.lastname) actor_name
    FROM student_status_history ssh
    INNER JOIN students s ON s.id=ssh.student_id
    LEFT JOIN users actor ON actor.id=ssh.actor_user_id
    UNION ALL
    SELECT seh.id event_id,'staff' history_type,COALESCE(t.employee_code,u.username) entity_code,
           CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) entity_name,
           seh.old_status,seh.new_status,DATE_FORMAT(seh.effective_on,'%Y-%m-%d') changed_on,
           seh.reason,CONCAT(COALESCE(actor.prefix,''),actor.firstname,' ',actor.lastname) actor_name
    FROM staff_employment_history seh
    INNER JOIN teachers t ON t.id=seh.teacher_id
    INNER JOIN users u ON u.id=t.user_id
    LEFT JOIN users actor ON actor.id=seh.actor_user_id`;
}

async function getHistory(params: SearchParams) {
  const q = queryText(params.q);
  const type = historyType(params.type);
  const search = `%${q}%`;
  const where = `WHERE (:type='' OR history_type=:type)
                   AND (:q='' OR entity_code LIKE :search OR entity_name LIKE :search
                        OR old_status LIKE :search OR new_status LIKE :search OR reason LIKE :search)`;
  const values = { q, search, type };
  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total FROM (${unionQuery()}) history ${where}`,
    values,
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(pageParam(params.page), total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<HistoryRow[]>(
    `SELECT * FROM (${unionQuery()}) history
     ${where}
     ORDER BY changed_on DESC,event_id DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    values,
  );
  return { page, rows, total };
}

function TypeLabel({ type }: { type: HistoryRow["history_type"] }) {
  return (
    <span className="inline-flex rounded-md bg-muted px-2 py-1 text-xs font-medium">
      {type === "student" ? "นักเรียน" : "บุคลากร"}
    </span>
  );
}

export default async function LifecycleHistoryPage({ searchParams }: Props) {
  await requireRole(["admin"]);
  const params = await searchParams ?? {};
  const { page, rows, total } = await getHistory(params);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">งานทะเบียนและบุคลากร</p>
          <h2 className="mt-1 text-2xl font-semibold">ประวัติการเปลี่ยนสถานะ</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ตรวจสอบการรับเข้า ย้ายออก จบการศึกษา ลาออก และการเปลี่ยนสถานะย้อนหลัง
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/lifecycle"><ArrowLeft className="h-4 w-4" />กลับหน้าจัดการสถานะ</Link>
        </Button>
      </section>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" />ค้นหาและกรอง</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-end">
            <label className="space-y-1.5 text-sm font-medium">
              <span>คำค้นหา</span>
              <Input defaultValue={params.q ?? ""} name="q" placeholder="รหัส ชื่อ สถานะ หรือเหตุผล" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>ประเภท</span>
              <Select defaultValue={params.type ?? ""} name="type">
                <option value="">ทั้งหมด</option>
                <option value="student">นักเรียน</option>
                <option value="staff">บุคลากร</option>
              </Select>
            </label>
            <div className="flex gap-2">
              <Button type="submit" variant="outline"><Search className="h-4 w-4" />ค้นหา</Button>
              <Button asChild variant="ghost"><Link href="/admin/lifecycle/history">ล้าง</Link></Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2"><History className="h-5 w-5" />รายการย้อนหลัง</span>
            <span className="text-sm font-medium text-muted-foreground">{total.toLocaleString("th-TH")} รายการ</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <div className="divide-y px-4 md:hidden">
            {rows.map((row) => (
              <article className="space-y-2 py-4" key={`${row.history_type}-${row.event_id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{row.entity_name}</p>
                    <p className="text-sm text-muted-foreground">{row.entity_code}</p>
                  </div>
                  <TypeLabel type={row.history_type} />
                </div>
                <p className="text-sm"><span className="text-muted-foreground">สถานะ: </span>{row.old_status ?? "เริ่มต้น"} → {row.new_status}</p>
                <p className="text-sm"><span className="text-muted-foreground">วันที่: </span>{formatThaiDate(row.changed_on)}</p>
                <p className="text-sm"><span className="text-muted-foreground">เหตุผล: </span>{row.reason ?? "-"}</p>
                <p className="text-xs text-muted-foreground">ผู้บันทึก {row.actor_name ?? "ระบบ"}</p>
              </article>
            ))}
            {!rows.length ? <p className="py-10 text-center text-sm text-muted-foreground">ไม่พบประวัติตามเงื่อนไข</p> : null}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <Table className="min-w-[900px]">
              <TableHeader><TableRow><TableHead>วันที่</TableHead><TableHead>ประเภท</TableHead><TableHead>รหัส / ชื่อ</TableHead><TableHead>สถานะเดิม</TableHead><TableHead>สถานะใหม่</TableHead><TableHead>เหตุผล</TableHead><TableHead>ผู้บันทึก</TableHead></TableRow></TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={`${row.history_type}-${row.event_id}`}>
                    <TableCell className="whitespace-nowrap">{formatThaiDate(row.changed_on)}</TableCell>
                    <TableCell><TypeLabel type={row.history_type} /></TableCell>
                    <TableCell><p className="font-medium">{row.entity_name}</p><p className="text-xs text-muted-foreground">{row.entity_code}</p></TableCell>
                    <TableCell>{row.old_status ?? "เริ่มต้น"}</TableCell>
                    <TableCell className="font-medium">{row.new_status}</TableCell>
                    <TableCell>{row.reason ?? "-"}</TableCell>
                    <TableCell>{row.actor_name ?? "ระบบ"}</TableCell>
                  </TableRow>
                ))}
                {!rows.length ? <TableRow><TableCell className="py-10 text-center text-muted-foreground" colSpan={7}>ไม่พบประวัติตามเงื่อนไข</TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </div>
          <PaginationControls currentPage={page} pageSize={PAGE_SIZE} params={params} pathname="/admin/lifecycle/history" total={total} />
        </CardContent>
      </Card>
    </div>
  );
}
