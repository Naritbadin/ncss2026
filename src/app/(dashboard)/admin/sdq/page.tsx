import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ClipboardList } from "lucide-react";

import { voidSdqAssessmentAction } from "@/actions/sdq";
import { InlineActionForm } from "@/components/inline-action-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";

type AssessmentRow = RowDataPacket & {
  id: number;
  round_name: string;
  student_code: string;
  fullname: string;
  evaluator_role: string;
  submitted_date: string;
  total_difficulties_result: string | null;
};

type AdminSdqPageProps = {
  searchParams?: Promise<{ error?: string; page?: string }>;
};

const PAGE_SIZE = 25;

export default async function AdminSdqPage({ searchParams }: AdminSdqPageProps) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total
     FROM sdq_assessments
     WHERE status = 'submitted'`,
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [assessments] = await db.execute<AssessmentRow[]>(
    `SELECT a.id,
            r.name round_name,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            a.evaluator_role,
            DATE_FORMAT(a.submitted_at, '%Y-%m-%d') submitted_date,
            a.total_difficulties_result
     FROM sdq_assessments a
     INNER JOIN sdq_rounds r ON r.id = a.round_id
     INNER JOIN students s ON s.id = a.student_id
     WHERE a.status = 'submitted'
     ORDER BY a.submitted_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
  );

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">Admin SDQ</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal">ศูนย์ควบคุม SDQ</h1>
          <p className="mt-1 text-sm text-muted-foreground">จัดการรอบประเมินและเปิดให้ประเมินใหม่เมื่อมีข้อมูลผิดพลาด</p>
        </div>
        <Button asChild>
          <Link href="/admin/sdq/rounds">จัดการรอบประเมิน</Link>
        </Button>
      </section>

      {params?.error === "not-found" ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm font-medium text-destructive">ไม่พบผลประเมินที่เปิดให้ประเมินใหม่ได้ หรือรายการนี้ถูกเปิดใหม่ไปแล้ว</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            ผลประเมินล่าสุด
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 lg:hidden">
            {assessments.map((row) => (
              <article className="space-y-3 rounded-md border bg-white p-4" key={row.id}>
                <div>
                  <p className="text-sm text-muted-foreground">{row.round_name}</p>
                  <h3 className="font-semibold">{row.student_code} · {row.fullname}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{row.evaluator_role} · {formatThaiDate(row.submitted_date)}</p>
                  <p className="mt-2 text-sm font-medium">ผลรวม: {row.total_difficulties_result ?? "-"}</p>
                </div>
                <InlineActionForm action={voidSdqAssessmentAction} className="grid gap-2" successMessage="">
                  <input name="assessmentId" type="hidden" value={row.id} />
                  <Input name="reason" placeholder="เหตุผลที่เปิดให้ประเมินใหม่" required />
                  <SubmitButton pendingText="กำลังเปิดใหม่" size="sm" variant="outline">เปิดให้ประเมินใหม่</SubmitButton>
                </InlineActionForm>
              </article>
            ))}
          </div>
          <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>รอบ</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>ผู้ประเมิน</TableHead>
                  <TableHead>วันที่ส่ง</TableHead>
                  <TableHead>ผลรวม</TableHead>
                  <TableHead>เปิดให้ประเมินใหม่</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assessments.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.round_name}</TableCell>
                    <TableCell>{row.student_code} · {row.fullname}</TableCell>
                    <TableCell>{row.evaluator_role}</TableCell>
                    <TableCell>{formatThaiDate(row.submitted_date)}</TableCell>
                    <TableCell>{row.total_difficulties_result ?? "-"}</TableCell>
                    <TableCell>
                      <InlineActionForm
                        action={voidSdqAssessmentAction}
                        className="flex min-w-72 flex-wrap gap-2"
                        feedbackClassName="w-full"
                        successMessage=""
                      >
                        <input name="assessmentId" type="hidden" value={row.id} />
                        <Input name="reason" placeholder="เหตุผล" required />
                        <SubmitButton pendingText="กำลังเปิดใหม่" size="sm" variant="outline">เปิดใหม่</SubmitButton>
                      </InlineActionForm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={params}
            pathname="/admin/sdq"
            total={total}
          />
        </CardContent>
      </Card>
    </div>
  );
}
