import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import { createSdqRoundAction, updateSdqRoundStatusAction } from "@/actions/sdq";
import { InlineActionForm } from "@/components/inline-action-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ThaiDateInput } from "@/components/thai-date-input";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";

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
  searchParams?: Promise<{ error?: string; page?: string }>;
};

const PAGE_SIZE = 25;
const ROUNDS_PATH = "/admin/sdq/rounds";

const errorMessages: Record<string, string> = {
  busy: "มีผู้ใช้อื่นกำลังแก้ไขรอบประเมิน กรุณารอสักครู่แล้วลองอีกครั้ง",
  configuration: "ปีการศึกษา ภาคเรียน หรือช่วงวันที่ของรอบไม่สัมพันธ์กัน กรุณาตรวจสอบใหม่",
  dates: "วันที่ปิดรอบต้องไม่มาก่อนวันที่เปิดรอบ",
  invalid: "ข้อมูลรอบประเมินไม่ครบหรือไม่ถูกต้อง กรุณาตรวจสอบทุกช่อง",
  "not-found": "ไม่พบรอบประเมินที่ต้องการแก้ไข กรุณาโหลดหน้าใหม่",
  overlap: "มีรอบประเมินสถานะเปิดที่ช่วงวันที่ซ้อนกันอยู่แล้ว",
};

const statusOptions = [
  { label: "ฉบับร่าง", value: "draft" },
  { label: "เปิดประเมิน", value: "open" },
  { label: "ปิดรอบ", value: "closed" },
  { label: "เก็บถาวร", value: "archived" },
];

const statusLabels = new Map(statusOptions.map((item) => [item.value, item.label]));

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "open"
      ? "bg-emerald-50 text-emerald-800"
      : status === "closed"
        ? "bg-amber-50 text-amber-800"
        : status === "archived"
          ? "bg-muted text-muted-foreground"
          : "bg-blue-50 text-blue-800";

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>
      {statusLabels.get(status) ?? status}
    </span>
  );
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default async function AdminSdqRoundsPage({
  searchParams,
}: AdminSdqRoundsPageProps) {
  await requireRole(["admin"]);
  const params = (await searchParams) ?? {};
  const [[years], [terms], [rounds]] = await Promise.all([
    db.execute<AcademicYearRow[]>(
      `SELECT id, name FROM academic_years ORDER BY buddhist_year DESC`,
    ),
    db.execute<TermRow[]>(
      `SELECT t.id,CONCAT(ay.name,' - ภาคเรียนที่ ',t.term_no) label
       FROM terms t
       INNER JOIN academic_years ay ON ay.id=t.academic_year_id
       ORDER BY ay.buddhist_year DESC,t.term_no`,
    ),
    db.execute<RoundRow[]>(
      `SELECT id, name, DATE_FORMAT(starts_on, '%Y-%m-%d') starts_on,
              DATE_FORMAT(ends_on, '%Y-%m-%d') ends_on, status
       FROM sdq_rounds
       ORDER BY starts_on DESC, id DESC`,
    ),
  ]);
  const page = clampPage(pageParam(params.page), rounds.length, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const visibleRounds = rounds.slice(offset, offset + PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        description="เปิดรอบประเมินทุก 6 เดือน ติดตามช่วงเก็บข้อมูล และปิดรอบเมื่อสิ้นสุดการประเมิน"
        eyebrow="Admin SDQ"
        title="จัดการรอบประเมิน"
      />

      <SectionNav
        activeHref={ROUNDS_PATH}
        items={[
          { href: "/admin/sdq", label: "ภาพรวม SDQ" },
          { href: ROUNDS_PATH, label: "รอบประเมิน" },
        ]}
        label="เมนูจัดการ SDQ"
      />

      {params.error && errorMessages[params.error] ? (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          role="alert"
        >
          {errorMessages[params.error]}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>สร้างรอบประเมิน</CardTitle>
        </CardHeader>
        <CardContent>
          <InlineActionForm
            action={createSdqRoundAction}
            className="grid gap-4 md:grid-cols-2"
            feedbackClassName="md:col-span-2"
          >
            <FormField label="ชื่อรอบ" required>
              <Input name="name" placeholder="SDQ 2569 รอบที่ 1" required />
            </FormField>
            <FormField label="ปีการศึกษา" required>
              <Select name="academicYearId" required>
                {years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="ภาคเรียน">
              <Select name="termId">
                <option value="">ไม่ระบุ</option>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="สถานะเริ่มต้น" required>
              <Select name="status">
                {statusOptions.slice(0, 2).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="วันที่เปิด" required>
              <ThaiDateInput name="startsOn" required />
            </FormField>
            <FormField label="วันที่ปิด" required>
              <ThaiDateInput name="endsOn" required />
            </FormField>
            <div className="md:col-span-2">
              <SubmitButton pendingText="กำลังสร้าง">สร้างรอบประเมิน</SubmitButton>
            </div>
          </InlineActionForm>
        </CardContent>
      </Card>

      <section aria-labelledby="sdq-round-list-title" className="space-y-4">
        <header>
          <h2 className="text-lg font-semibold" id="sdq-round-list-title">
            รอบประเมินทั้งหมด
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ทั้งหมด {rounds.length.toLocaleString("th-TH")} รอบ แสดงหน้าละ {PAGE_SIZE} รายการ
          </p>
        </header>

        {rounds.length ? (
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="divide-y">
              {visibleRounds.map((round) => (
                <article
                  className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_auto_320px] lg:items-center"
                  key={round.id}
                >
                  <div className="min-w-0">
                    <h3 className="font-semibold">{round.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatDate(round.starts_on)} - {formatDate(round.ends_on)}
                    </p>
                  </div>
                  <StatusBadge status={round.status} />
                  <InlineActionForm
                    action={updateSdqRoundStatusAction}
                    className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
                    feedbackClassName="sm:col-span-2"
                  >
                    <input name="roundId" type="hidden" value={round.id} />
                    <Select
                      aria-label={`สถานะใหม่สำหรับ ${round.name}`}
                      defaultValue={round.status}
                      name="status"
                    >
                      {statusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                    <SubmitButton pendingText="กำลังบันทึก" size="sm" variant="outline">
                      บันทึกสถานะ
                    </SubmitButton>
                  </InlineActionForm>
                </article>
              ))}
            </div>
            <PaginationControls
              currentPage={page}
              pageSize={PAGE_SIZE}
              pathname={ROUNDS_PATH}
              total={rounds.length}
            />
          </div>
        ) : (
          <EmptyState
            description="สร้างรอบประเมินแรกจากแบบฟอร์มด้านบน"
            title="ยังไม่มีรอบประเมิน"
          />
        )}
      </section>

      <Button asChild size="sm" variant="ghost">
        <Link href="/admin/sdq">กลับหน้าภาพรวม SDQ</Link>
      </Button>
    </div>
  );
}
