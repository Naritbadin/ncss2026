import type { RowDataPacket } from "mysql2";
import { ClipboardList } from "lucide-react";

import { voidSdqAssessmentAction } from "@/actions/sdq";
import { InlineActionForm } from "@/components/inline-action-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { SubmitButton } from "@/components/ui/submit-button";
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

const evaluatorRoleLabels: Record<string, string> = {
  parent: "ผู้ปกครองประเมิน",
  self: "นักเรียนประเมินตนเอง",
  teacher: "ครูประเมิน",
};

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
      <PageHeader
        description="จัดการรอบประเมินและเปิดให้ประเมินใหม่เมื่อมีข้อมูลผิดพลาด"
        title="จัดการแบบประเมิน SDQ"
      />

      <SectionNav
        activeHref="/admin/sdq"
        items={[
          { href: "/admin/sdq", label: "ภาพรวม SDQ" },
          { href: "/admin/sdq/rounds", label: "รอบประเมิน" },
        ]}
        label="เมนูจัดการ SDQ"
      />

      {params?.error === "not-found" ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" role="alert">
          ไม่พบผลประเมินที่เปิดให้ประเมินใหม่ได้ หรือรายการนี้ถูกเปิดใหม่ไปแล้ว
        </div>
      ) : null}

      <section className="space-y-4" aria-labelledby="admin-sdq-assessments-title">
        <header>
          <h2 className="flex items-center gap-2 text-lg font-semibold" id="admin-sdq-assessments-title">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            ผลประเมินล่าสุด
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ผลที่ส่งแล้วทั้งหมด {total.toLocaleString("th-TH")} รายการ
          </p>
        </header>

        {assessments.length ? (
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="divide-y">
            {assessments.map((row) => (
              <article className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_180px_160px_320px] xl:items-center" key={row.id}>
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">{row.round_name}</p>
                  <h3 className="truncate font-semibold">{row.student_code} · {row.fullname}</h3>
                </div>
                <div className="text-sm">
                  <p className="font-medium">{evaluatorRoleLabels[row.evaluator_role] ?? row.evaluator_role}</p>
                  <p className="text-muted-foreground">{formatThaiDate(row.submitted_date)}</p>
                </div>
                <p className="text-sm font-medium">ผลรวม: {row.total_difficulties_result ?? "-"}</p>
                <InlineActionForm action={voidSdqAssessmentAction} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" feedbackClassName="sm:col-span-2" successMessage="">
                  <input name="assessmentId" type="hidden" value={row.id} />
                  <Input aria-label={`เหตุผลที่เปิดผลของ ${row.fullname} ให้ประเมินใหม่`} name="reason" placeholder="เหตุผลที่เปิดให้ประเมินใหม่" required />
                  <SubmitButton pendingText="กำลังเปิดใหม่" size="sm" variant="outline">เปิดให้ประเมินใหม่</SubmitButton>
                </InlineActionForm>
              </article>
            ))}
            </div>
            <PaginationControls
              currentPage={page}
              pageSize={PAGE_SIZE}
              params={params}
              pathname="/admin/sdq"
              total={total}
            />
          </div>
        ) : (
          <EmptyState
            description="เมื่อมีการส่งแบบประเมิน รายการล่าสุดจะแสดงที่นี่"
            icon={ClipboardList}
            title="ยังไม่มีผลประเมินที่ส่งแล้ว"
          />
        )}
      </section>
    </div>
  );
}
