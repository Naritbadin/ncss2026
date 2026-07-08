import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { AlertTriangle, CheckCircle2, DatabaseZap, ExternalLink, ShieldAlert } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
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
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Metric = {
  count: number;
  label: string;
  tone: "ok" | "warning" | "danger";
};

type Issue = RowDataPacket & {
  action_href: string;
  action_label: string;
  category: string;
  detail: string;
  issue_type: string;
  ref_id: number | string | null;
  severity: "warning" | "danger";
  title: string;
};

type DataHealthPageProps = {
  searchParams?: Promise<{ page?: string }>;
};

const PAGE_SIZE = 25;

function SeverityBadge({ severity }: { severity: Issue["severity"] }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        severity === "danger"
          ? "bg-red-50 text-red-700 ring-red-100"
          : "bg-amber-50 text-amber-700 ring-amber-100",
      )}
    >
      {severity === "danger" ? <ShieldAlert className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
      {severity === "danger" ? "ต้องแก้ก่อนใช้งาน" : "ควรตรวจสอบ"}
    </span>
  );
}

function IssueMobileList({ issues }: { issues: Issue[] }) {
  if (!issues.length) {
    return (
      <EmptyState
        className="border-0 md:hidden"
        icon={CheckCircle2}
        title="ยังไม่พบประเด็นผิดปกติ"
        description="ชุดตรวจปัจจุบันไม่พบข้อมูลที่ต้องแก้ไข"
      />
    );
  }

  return (
    <div className="divide-y md:hidden">
      {issues.map((issue, index) => (
        <article className="space-y-3 py-4" key={`${issue.issue_type}-${issue.ref_id}-${index}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{issue.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{issue.detail}</p>
            </div>
            <SeverityBadge severity={issue.severity} />
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <span className="rounded bg-muted px-2 py-1">{issue.category}</span>
            <code className="rounded bg-muted px-2 py-1">{issue.issue_type}</code>
            <span className="rounded bg-muted px-2 py-1">อ้างอิง {issue.ref_id ?? "-"}</span>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href={issue.action_href}>
              <ExternalLink className="h-4 w-4" />
              {issue.action_label}
            </Link>
          </Button>
        </article>
      ))}
    </div>
  );
}

async function getHealthData(page: number) {
  const [[activeYearRow]] = await db.execute<RowDataPacket[]>(
    `SELECT id,name FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const activeYearId = Number(activeYearRow?.id ?? 0);

  const [metricsRows] = await db.execute<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM students WHERE deleted_at IS NULL AND (current_status_code='studying' OR (current_status_code IS NULL AND status='กำลังศึกษา'))) active_students,
       (SELECT COUNT(*) FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','executive') AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน') active_staff,
       (SELECT COUNT(*) FROM classrooms WHERE academic_year_id=:activeYearId) classrooms,
       (SELECT COUNT(*) FROM classroom_advisors ca INNER JOIN classrooms c ON c.id=ca.classroom_id WHERE c.academic_year_id=:activeYearId) advisors`,
    { activeYearId },
  );

  const [issues] = activeYearId
    ? await db.execute<Issue[]>(
        `SELECT * FROM (
          SELECT 'student_without_enrollment' issue_type,'นักเรียน' category,s.id ref_id,
                 CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname) title,
                 'นักเรียนสถานะกำลังศึกษา แต่ยังไม่มีห้องในปีปัจจุบัน' detail,
                 'danger' severity, 1 severity_rank,
                 CONCAT('/admin/people?type=students&q=',s.student_code) action_href,
                 'เปิดข้อมูลนักเรียน' action_label
          FROM students s
          LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:activeYearId
          WHERE s.deleted_at IS NULL
            AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
            AND se.id IS NULL

          UNION ALL
          SELECT 'duplicate_student_number' issue_type,'ห้องเรียน' category,c.id ref_id,c.name title,
                 CONCAT('เลขที่ ',se.student_number,' ซ้ำ ',COUNT(*),' คน') detail,
                 'danger' severity, 1 severity_rank,
                 CONCAT('/admin/academic-year?classroomId=',c.id) action_href,
                 'แก้เลขที่นักเรียน' action_label
          FROM student_enrollments se
          INNER JOIN classrooms c ON c.id=se.classroom_id
          WHERE se.academic_year_id=:activeYearId AND se.student_number IS NOT NULL
          GROUP BY c.id,c.name,se.student_number
          HAVING COUNT(*)>1

          UNION ALL
          SELECT 'classroom_without_advisor' issue_type,'ห้องเรียน' category,c.id ref_id,c.name title,
                 'ห้องเรียนยังไม่มีครูที่ปรึกษาหลัก' detail,
                 'warning' severity, 2 severity_rank,
                 CONCAT('/admin/academic-year?classroomId=',c.id) action_href,
                 'จัดการที่ปรึกษา' action_label
          FROM classrooms c
          LEFT JOIN classroom_advisors ca ON ca.classroom_id=c.id AND ca.is_primary=TRUE
          WHERE c.academic_year_id=:activeYearId AND ca.id IS NULL

          UNION ALL
          SELECT 'inactive_advisor' issue_type,'บุคลากร' category,u.id ref_id,
                 CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) title,
                 CONCAT('ยังเป็นที่ปรึกษา ',c.name,' แต่สถานะบุคลากรคือ ',COALESCE(t.employment_status,'-')) detail,
                 'danger' severity, 1 severity_rank,
                 CONCAT('/admin/people?type=staff&q=',u.username) action_href,
                 'เปิดข้อมูลบุคลากร' action_label
          FROM classroom_advisors ca
          INNER JOIN classrooms c ON c.id=ca.classroom_id
          INNER JOIN users u ON u.id=ca.teacher_user_id
          LEFT JOIN teachers t ON t.user_id=u.id
          WHERE c.academic_year_id=:activeYearId
            AND COALESCE(t.employment_status,'ปฏิบัติงาน')<>'ปฏิบัติงาน'

          UNION ALL
          SELECT 'student_without_number' issue_type,'นักเรียน' category,s.id ref_id,
                 CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname) title,
                 CONCAT('อยู่ห้อง ',c.name,' แต่ยังไม่มีเลขที่') detail,
                 'warning' severity, 2 severity_rank,
                 CONCAT('/admin/people?type=students&q=',s.student_code) action_href,
                 'เปิดข้อมูลนักเรียน' action_label
          FROM student_enrollments se
          INNER JOIN students s ON s.id=se.student_id
          INNER JOIN classrooms c ON c.id=se.classroom_id
          WHERE se.academic_year_id=:activeYearId
            AND se.status='กำลังศึกษา'
            AND se.student_number IS NULL
            AND s.deleted_at IS NULL

          UNION ALL
          SELECT 'staff_without_profile' issue_type,'บุคลากร' category,u.id ref_id,
                 CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) title,
                 'บัญชีผู้ใช้ครู/ผู้บริหารยังไม่มีข้อมูลบุคลากรในตาราง teachers' detail,
                 'warning' severity, 2 severity_rank,
                 CONCAT('/admin/people?type=staff&q=',u.username) action_href,
                 'เปิดข้อมูลบุคลากร' action_label
          FROM users u
          LEFT JOIN teachers t ON t.user_id=u.id
          WHERE u.deleted_at IS NULL AND u.role IN ('teacher','admin','executive') AND t.id IS NULL

          UNION ALL
          SELECT 'staff_without_department' issue_type,'บุคลากร' category,t.id ref_id,
                 CONCAT(COALESCE(t.prefix,''),t.firstname,' ',t.lastname) title,
                 'บุคลากรปฏิบัติงานอยู่ แต่ยังไม่มีกลุ่มสาระ/ฝ่ายหลัก' detail,
                 'warning' severity, 2 severity_rank,
                 CONCAT('/admin/people?type=staff&q=',COALESCE(t.employee_code,t.firstname)) action_href,
                 'เปิดข้อมูลบุคลากร' action_label
          FROM teachers t
          LEFT JOIN teacher_department_memberships tdm ON tdm.teacher_id=t.id AND tdm.is_primary=TRUE
          WHERE t.deleted_at IS NULL AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน' AND tdm.id IS NULL

          UNION ALL
          SELECT 'academic_year_without_active_term' issue_type,'ปีการศึกษา' category,ay.id ref_id,ay.name title,
                 'ปีการศึกษาที่ใช้งานอยู่ยังไม่มีภาคเรียน active' detail,
                 'danger' severity, 1 severity_rank,
                 '/admin/academic-year' action_href,
                 'จัดการปีการศึกษา' action_label
          FROM academic_years ay
          LEFT JOIN terms t ON t.academic_year_id=ay.id AND t.is_active=TRUE
          WHERE ay.id=:activeYearId
          GROUP BY ay.id,ay.name
          HAVING COUNT(t.id)=0
        ) issues
        ORDER BY severity_rank, category, issue_type, title
        LIMIT 300`,
        { activeYearId },
      )
    : [
        [
          {
            action_href: "/admin/academic-year",
            action_label: "จัดการปีการศึกษา",
            category: "ปีการศึกษา",
            detail: "ยังไม่มีปีการศึกษาที่ตั้งเป็น active ระบบรายวันจะอ้างอิงข้อมูลไม่ได้",
            issue_type: "active_year_required",
            ref_id: null,
            severity: "danger",
            title: "ยังไม่มีปีการศึกษาที่ใช้งานอยู่",
          } as Issue,
        ],
        [],
      ];

  const totalIssues = issues.length;
  const dangerCount = issues.filter((issue) => issue.severity === "danger").length;
  const warningCount = issues.filter((issue) => issue.severity === "warning").length;
  const pagedIssues = issues.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const metrics: Metric[] = [
    { count: Number(metricsRows[0]?.active_students ?? 0), label: "นักเรียนกำลังศึกษา", tone: "ok" },
    { count: Number(metricsRows[0]?.active_staff ?? 0), label: "บุคลากรปฏิบัติงาน", tone: "ok" },
    { count: Number(metricsRows[0]?.classrooms ?? 0), label: "ห้องเรียนปีปัจจุบัน", tone: "ok" },
    { count: dangerCount, label: "เรื่องที่ต้องแก้ก่อนใช้งาน", tone: dangerCount ? "danger" : "ok" },
    { count: warningCount, label: "เรื่องที่ควรตรวจสอบ", tone: warningCount ? "warning" : "ok" },
  ];

  return { activeYearName: activeYearRow?.name ? String(activeYearRow.name) : "-", issues: pagedIssues, metrics, totalIssues };
}

export default async function DataHealthPage({ searchParams }: DataHealthPageProps) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const page = pageParam(params?.page);
  const { activeYearName, issues, metrics, totalIssues } = await getHealthData(page);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">คุณภาพข้อมูล</p>
          <h2 className="mt-1 text-2xl font-semibold">ตรวจสุขภาพข้อมูล</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ปีที่ตรวจ: {activeYearName} · ใช้เช็คก่อนเปิดใช้งานรายวันหรือก่อนสรุปรายงานผู้บริหาร
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/people">เปิดทะเบียนกลาง</Link>
        </Button>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
              {metric.tone === "danger" ? (
                <ShieldAlert className="h-8 w-8 text-red-600" />
              ) : metric.tone === "warning" ? (
                <AlertTriangle className="h-8 w-8 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-8 w-8 text-brand" />
              )}
              <div>
                <p className="text-2xl font-semibold tabular-nums">{metric.count}</p>
                <p className="text-sm text-muted-foreground">{metric.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <DatabaseZap className="h-5 w-5" />
            รายการที่ควรตรวจสอบ
          </CardTitle>
          <CardDescription>
            ระบบแสดงเฉพาะรายการที่มีผลต่อการใช้งานจริง เช่น เช็คชื่อไม่ได้ รายงานผิด หรือข้อมูลผู้ใช้ไม่ครบ
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <IssueMobileList issues={issues} />
          <div className="hidden overflow-x-auto md:block">
            <Table className="min-w-[980px]">
              <TableHeader>
                <TableRow>
                  <TableHead>ระดับ</TableHead>
                  <TableHead>กลุ่มข้อมูล</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead>รายละเอียด</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead className="text-right">เครื่องมือ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {issues.map((issue, index) => (
                  <TableRow key={`${issue.issue_type}-${issue.ref_id}-${index}`}>
                    <TableCell><SeverityBadge severity={issue.severity} /></TableCell>
                    <TableCell>{issue.category}</TableCell>
                    <TableCell>
                      <p className="font-medium">{issue.title}</p>
                      <code className="mt-1 block text-xs text-muted-foreground">{issue.issue_type} · {issue.ref_id ?? "-"}</code>
                    </TableCell>
                    <TableCell>{issue.detail}</TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
                          issue.severity === "danger"
                            ? "bg-red-50 text-red-700 ring-red-100"
                            : "bg-amber-50 text-amber-700 ring-amber-100",
                        )}
                      >
                        {issue.severity === "danger" ? "ต้องแก้" : "รอตรวจสอบ"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link href={issue.action_href}>
                          <ExternalLink className="h-4 w-4" />
                          {issue.action_label}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!issues.length ? (
                  <TableRow>
                    <TableCell className="py-10" colSpan={6}>
                      <EmptyState
                        className="border-0"
                        icon={CheckCircle2}
                        title="ยังไม่พบประเด็นผิดปกติ"
                        description="ข้อมูลหลักพร้อมสำหรับงานประจำวันตามชุดตรวจปัจจุบัน"
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={params}
            pathname="/admin/data-health"
            total={totalIssues}
          />
        </CardContent>
      </Card>
    </div>
  );
}
