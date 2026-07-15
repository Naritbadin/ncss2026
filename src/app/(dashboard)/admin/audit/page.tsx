import type { RowDataPacket } from "mysql2";
import { ClipboardList, Search } from "lucide-react";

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
import {
  auditRetentionCutoff,
  auditRetentionDays,
  sanitizeAuditPayload,
} from "@/lib/audit-policy";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { normalizeDateInput } from "@/lib/school-time";

type Props = {
  searchParams?: Promise<{
    action?: string;
    entity?: string;
    from?: string;
    page?: string;
    q?: string;
    to?: string;
  }>;
};

type AuditRow = RowDataPacket & {
  id: number;
  action: string;
  entity_table: string;
  entity_id: number | null;
  reason: string | null;
  created_at: string;
  actor_name: string | null;
  actor_username: string | null;
  old_values: string | null;
  new_values: string | null;
};

function text(value?: string) {
  return String(value ?? "").trim();
}

function date(value?: string) {
  return normalizeDateInput(value) ?? "";
}

function shortJson(value: string | null) {
  if (!value) return "-";
  try {
    return JSON.stringify(sanitizeAuditPayload(JSON.parse(value))).slice(0, 160);
  } catch {
    return value.slice(0, 160);
  }
}

function AuditMobileList({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) {
    return (
      <div className="flex min-h-32 flex-col items-center justify-center p-6 text-center md:hidden">
        <ClipboardList className="h-8 w-8 text-muted-foreground" />
        <p className="mt-2 font-medium">ไม่พบประวัติตามเงื่อนไข</p>
        <p className="mt-1 text-sm text-muted-foreground">ลองปรับคำค้นหา ช่วงวันที่ หรือประเภทข้อมูลอีกครั้ง</p>
      </div>
    );
  }

  return (
    <div className="divide-y md:hidden">
      {rows.map((row) => (
        <article className="space-y-3 py-4" key={row.id}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{row.actor_name ?? "-"}</p>
              <p className="mt-1 text-sm text-muted-foreground">{row.created_at}</p>
            </div>
            <code className="shrink-0 rounded bg-muted px-2 py-1 text-xs">{row.action}</code>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-md bg-muted/50 p-2">
              <p className="text-xs text-muted-foreground">ตาราง</p>
              <p className="mt-0.5 truncate font-medium">{row.entity_table}</p>
            </div>
            <div className="rounded-md bg-muted/50 p-2">
              <p className="text-xs text-muted-foreground">อ้างอิง</p>
              <p className="mt-0.5 truncate font-medium">{row.entity_id ?? "-"}</p>
            </div>
          </div>
          <p className="text-sm">
            <span className="text-muted-foreground">เหตุผล: </span>
            {row.reason ?? "-"}
          </p>
          <details className="rounded-md border bg-white p-3">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">ดูข้อมูลที่บันทึก</summary>
            <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs text-muted-foreground">
              {shortJson(row.new_values)}
            </pre>
          </details>
        </article>
      ))}
    </div>
  );
}

const PAGE_SIZE = 25;

async function getAudit(params: Awaited<Props["searchParams"]>) {
  const action = text(params?.action);
  const entity = text(params?.entity);
  const from = date(params?.from);
  const requestedPage = pageParam(params?.page);
  const to = date(params?.to);
  const q = text(params?.q);
  const search = `%${q}%`;
  const retentionCutoff = auditRetentionCutoff().toISOString().slice(0, 19).replace("T", " ");
  const conditions = [
    "al.created_at>=:retentionCutoff",
    action ? "al.action=:action" : "",
    entity ? "al.entity_table=:entity" : "",
    from ? "DATE(al.created_at)>=:from" : "",
    to ? "DATE(al.created_at)<=:to" : "",
    q ? "(al.action LIKE :search OR al.entity_table LIKE :search OR al.reason LIKE :search OR u.username LIKE :search OR CONCAT(u.firstname,' ',u.lastname) LIKE :search)" : "",
  ].filter(Boolean).join(" AND ");

  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total
     FROM audit_logs al
     LEFT JOIN users u ON u.id=al.actor_user_id
     ${conditions ? `WHERE ${conditions}` : ""}`,
    { action, entity, from, retentionCutoff, search, to },
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);

  const [rows] = await db.execute<AuditRow[]>(
    `SELECT al.id,al.action,al.entity_table,al.entity_id,al.reason,
            DATE_FORMAT(al.created_at,'%Y-%m-%d %H:%i:%s') created_at,
            u.username actor_username,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) actor_name,
            CAST(al.old_values AS CHAR) old_values,CAST(al.new_values AS CHAR) new_values
     FROM audit_logs al
     LEFT JOIN users u ON u.id=al.actor_user_id
     ${conditions ? `WHERE ${conditions}` : ""}
     ORDER BY al.created_at DESC,al.id DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { action, entity, from, retentionCutoff, search, to },
  );

  const [actions] = await db.execute<RowDataPacket[]>(
    `SELECT DISTINCT action FROM audit_logs WHERE created_at>=:retentionCutoff ORDER BY action`,
    { retentionCutoff },
  );
  const [entities] = await db.execute<RowDataPacket[]>(
    `SELECT DISTINCT entity_table FROM audit_logs WHERE created_at>=:retentionCutoff ORDER BY entity_table`,
    { retentionCutoff },
  );
  return { actions, entities, page, rows, total };
}

export default async function AuditPage({ searchParams }: Props) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const { actions, entities, page, rows, total } = await getAudit(params);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ความปลอดภัยและตรวจสอบย้อนหลัง</p>
        <h2 className="mt-1 text-2xl font-semibold">Audit Log</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          ดูประวัติการเพิ่ม แก้ไข ลบ reset และ import โดยค่าข้อมูลส่วนบุคคลจะถูกปกป้อง และเก็บย้อนหลัง {auditRetentionDays().toLocaleString("th-TH")} วัน
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" />ค้นหาและกรอง</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 lg:grid-cols-6">
            <label className="space-y-1.5 text-sm font-medium lg:col-span-2">
              <span>คำค้นหา</span>
              <Input defaultValue={params?.q ?? ""} name="q" placeholder="action, table, ผู้ใช้, เหตุผล" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>Action</span>
              <Select defaultValue={params?.action ?? ""} name="action">
                <option value="">ทั้งหมด</option>
                {actions.map((row) => <option key={row.action} value={row.action}>{row.action}</option>)}
              </Select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>ตาราง</span>
              <Select defaultValue={params?.entity ?? ""} name="entity">
                <option value="">ทั้งหมด</option>
                {entities.map((row) => <option key={row.entity_table} value={row.entity_table}>{row.entity_table}</option>)}
              </Select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>จากวันที่</span>
              <Input defaultValue={params?.from ?? ""} name="from" type="date" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>ถึงวันที่</span>
              <Input defaultValue={params?.to ?? ""} name="to" type="date" />
            </label>
            <div className="grid gap-2 sm:flex sm:items-end lg:col-span-6">
              <Button className="w-full sm:w-auto" type="submit" variant="outline"><Search className="h-4 w-4" />ค้นหา</Button>
              <Button asChild variant="ghost"><a href="/admin/audit">ล้าง</a></Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2"><ClipboardList className="h-5 w-5" />รายการล่าสุด</span>
            <span className="text-sm font-medium text-muted-foreground">{total.toLocaleString("th-TH")} รายการ</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <AuditMobileList rows={rows} />
          <div className="hidden md:block">
            <Table className="min-w-[1100px]">
              <TableHeader>
                <TableRow>
                  <TableHead>เวลา</TableHead>
                  <TableHead>ผู้ทำรายการ</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Table</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>เหตุผล</TableHead>
                  <TableHead>ข้อมูลใหม่</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap">{row.created_at}</TableCell>
                    <TableCell>{row.actor_name ?? "-"}<div className="text-xs text-muted-foreground">{row.actor_username ?? ""}</div></TableCell>
                    <TableCell><code className="text-xs">{row.action}</code></TableCell>
                    <TableCell>{row.entity_table}</TableCell>
                    <TableCell>{row.entity_id ?? "-"}</TableCell>
                    <TableCell>{row.reason ?? "-"}</TableCell>
                    <TableCell className="max-w-[280px] text-xs text-muted-foreground">{shortJson(row.new_values)}</TableCell>
                  </TableRow>
                ))}
                {!rows.length ? (
                  <TableRow><TableCell className="py-8 text-center text-muted-foreground" colSpan={7}>ไม่พบประวัติตามเงื่อนไข</TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={params}
            pathname="/admin/audit"
            total={total}
          />
        </CardContent>
      </Card>
    </div>
  );
}
