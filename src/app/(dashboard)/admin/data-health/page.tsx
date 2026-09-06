import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { AlertTriangle, CheckCircle2, DatabaseZap, ExternalLink, HardDrive, ShieldAlert } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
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
import { getUploadStorageHealth, type UploadStorageHealth } from "@/lib/storage-health";
import { pendingUploadCleanupCount } from "@/lib/upload-cleanup";
import { retryUploadCleanup } from "@/actions/work-management";
import { InlineActionForm } from "@/components/inline-action-form";
import { SubmitButton } from "@/components/ui/submit-button";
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

const activeYearIssueSql = `
  SELECT 'student_without_enrollment' issue_type,'นักเรียน' category,s.id ref_id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname) title,
         'นักเรียนสถานะกำลังศึกษา แต่ยังไม่มีห้องในปีปัจจุบัน' detail,
         'danger' severity,1 severity_rank,
         CONCAT('/admin/people?type=students&q=',s.student_code) action_href,
         'เปิดข้อมูลนักเรียน' action_label
  FROM students s
  LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:activeYearId
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND se.id IS NULL

  UNION ALL
  SELECT 'student_without_birth_date','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'ยังไม่มีวันเกิด จึงไม่สามารถใช้รหัสผ่านวันเกิดเพื่อเข้าสู่ระบบได้',
         'danger',1,CONCAT('/student-access?status=missing&q=',s.student_code),
         'เพิ่มวันเกิด'
  FROM students s
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND s.birth_date IS NULL

  UNION ALL
  SELECT 'student_without_account','บัญชี',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'นักเรียนกำลังศึกษา แต่ยังไม่มีบัญชีสำหรับเข้าสู่ระบบ',
         'danger',1,CONCAT('/admin/people?type=students&q=',s.student_code),
         'เปิดข้อมูลนักเรียน'
  FROM students s
  LEFT JOIN student_accounts sa ON sa.student_id=s.id
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND sa.id IS NULL

  UNION ALL
  SELECT 'active_student_locked_account','บัญชี',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'นักเรียนกำลังศึกษา แต่บัญชีถูกล็อกอยู่',
         'danger',1,CONCAT('/admin/people?type=students&q=',s.student_code),
         'เปิดข้อมูลนักเรียน'
  FROM students s
  INNER JOIN student_accounts sa ON sa.student_id=s.id AND sa.locked_at IS NOT NULL
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))

  UNION ALL
  SELECT 'duplicate_student_number','ห้องเรียน',c.id,c.name,
         CONCAT('เลขที่ ',se.student_number,' ซ้ำ ',COUNT(*),' คน'),
         'danger',1,CONCAT('/admin/academic-year?classroomId=',c.id),
         'แก้เลขที่นักเรียน'
  FROM student_enrollments se
  INNER JOIN classrooms c ON c.id=se.classroom_id
  WHERE se.academic_year_id=:activeYearId AND se.student_number IS NOT NULL
  GROUP BY c.id,c.name,se.student_number
  HAVING COUNT(*)>1

  UNION ALL
  SELECT 'classroom_without_advisor','ห้องเรียน',c.id,c.name,
         'ห้องเรียนยังไม่มีครูที่ปรึกษาหลัก',
         'warning',2,CONCAT('/admin/academic-year?classroomId=',c.id),
         'จัดการที่ปรึกษา'
  FROM classrooms c
  LEFT JOIN classroom_advisors ca ON ca.classroom_id=c.id AND ca.is_primary=TRUE
  WHERE c.academic_year_id=:activeYearId AND ca.id IS NULL

  UNION ALL
  SELECT 'inactive_advisor','บุคลากร',u.id,
         CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname),
         CONCAT('ยังเป็นที่ปรึกษา ',c.name,' แต่สถานะบุคลากรคือ ',COALESCE(t.employment_status,'-')),
         'danger',1,CONCAT('/admin/people?type=staff&q=',u.username),
         'เปิดข้อมูลบุคลากร'
  FROM classroom_advisors ca
  INNER JOIN classrooms c ON c.id=ca.classroom_id
  INNER JOIN users u ON u.id=ca.teacher_user_id
  LEFT JOIN teachers t ON t.user_id=u.id
  WHERE c.academic_year_id=:activeYearId
    AND COALESCE(t.employment_status,'ปฏิบัติงาน')<>'ปฏิบัติงาน'

  UNION ALL
  SELECT 'student_without_number','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         CONCAT('อยู่ห้อง ',c.name,' แต่ยังไม่มีเลขที่'),
         'warning',2,CONCAT('/admin/people?type=students&q=',s.student_code),
         'เปิดข้อมูลนักเรียน'
  FROM student_enrollments se
  INNER JOIN students s ON s.id=se.student_id
  INNER JOIN classrooms c ON c.id=se.classroom_id
  WHERE se.academic_year_id=:activeYearId
    AND se.status='กำลังศึกษา' AND se.student_number IS NULL AND s.deleted_at IS NULL

  UNION ALL
  SELECT 'staff_without_profile','บุคลากร',u.id,
         CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname),
         'บัญชีผู้ใช้ครู/ผู้บริหารยังไม่มีข้อมูลบุคลากรในตาราง teachers',
         'warning',2,CONCAT('/admin/people?type=staff&q=',u.username),
         'เปิดข้อมูลบุคลากร'
  FROM users u
  LEFT JOIN teachers t ON t.user_id=u.id
  WHERE u.deleted_at IS NULL AND u.role IN ('teacher','admin','executive','trainee') AND t.id IS NULL

  UNION ALL
  SELECT 'staff_without_department','บุคลากร',t.id,
         CONCAT(COALESCE(t.prefix,''),t.firstname,' ',t.lastname),
         'บุคลากรปฏิบัติงานอยู่ แต่ยังไม่มีกลุ่มสาระ/ฝ่ายหลัก',
         'warning',2,CONCAT('/admin/people?type=staff&q=',COALESCE(t.employee_code,t.firstname)),
         'เปิดข้อมูลบุคลากร'
  FROM teachers t
  LEFT JOIN teacher_department_memberships tdm ON tdm.teacher_id=t.id AND tdm.is_primary=TRUE
  WHERE t.deleted_at IS NULL
    AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
    AND t.primary_department_id IS NULL AND tdm.id IS NULL

  UNION ALL
  SELECT 'orphan_parent','ครอบครัว',p.id,
         CONCAT(p.firstname,' ',p.lastname),
         'มีข้อมูลผู้ปกครองที่ไม่ได้เชื่อมกับนักเรียนคนใด ควรตรวจสอบที่มาของข้อมูล',
         'warning',2,'/admin/people?type=students','เปิดทะเบียนนักเรียน'
  FROM parents p
  LEFT JOIN student_parent_mappings spm ON spm.parent_id=p.id
  WHERE spm.parent_id IS NULL

  UNION ALL
  SELECT 'duplicate_student_parent_relationship','ครอบครัว',spm.student_id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         CONCAT('มีข้อมูลความสัมพันธ์ ',spm.relationship_type,' มากกว่า 1 รายการ'),
         'danger',1,CONCAT('/people/students/',s.id),'เปิดแฟ้มนักเรียน'
  FROM student_parent_mappings spm
  INNER JOIN students s ON s.id=spm.student_id
  GROUP BY spm.student_id,spm.relationship_type,s.id,s.student_code,s.prefix,s.firstname,s.lastname
  HAVING COUNT(*)>1

  UNION ALL
  SELECT 'duplicate_parent_identity','ครอบครัว',MIN(p.id),
         CONCAT(p.firstname,' ',p.lastname),
         CONCAT('ชื่อและเบอร์โทรเดียวกันซ้ำ ',COUNT(*),' รายการ อาจเป็นผู้ปกครองคนเดียวกันของพี่น้อง'),
         'warning',2,'/admin/people?type=students','เปิดทะเบียนนักเรียน'
  FROM parents p
  WHERE p.citizen_id IS NULL AND p.phone_number IS NOT NULL AND p.phone_number<>''
  GROUP BY p.firstname,p.lastname,p.phone_number
  HAVING COUNT(*)>1

  UNION ALL
  SELECT 'academic_year_without_active_term','ปีการศึกษา',ay.id,ay.name,
         'ปีการศึกษาที่ใช้งานอยู่ยังไม่มีภาคเรียน active',
         'danger',1,'/admin/academic-year','จัดการปีการศึกษา'
  FROM academic_years ay
  LEFT JOIN terms t ON t.academic_year_id=ay.id AND t.is_active=TRUE
  WHERE ay.id=:activeYearId
  GROUP BY ay.id,ay.name
  HAVING COUNT(t.id)=0
`;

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

function formatStorageBytes(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) return "ตรวจไม่ได้";
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

function StorageHealthCard({ health }: { health: UploadStorageHealth }) {
  const statusLabel = health.status === "ready"
    ? "พร้อมรับไฟล์"
    : health.status === "low_space"
      ? "พื้นที่เหลือน้อย — หยุดรับไฟล์ใหม่"
      : "ตรวจพื้นที่ไม่ได้ — หยุดรับไฟล์ใหม่";
  const statusClass = health.status === "ready"
    ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
    : health.status === "low_space"
      ? "bg-amber-50 text-amber-700 ring-amber-100"
      : "bg-red-50 text-red-700 ring-red-100";

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2">
          <HardDrive className="h-5 w-5" />
          พื้นที่จัดเก็บไฟล์
        </CardTitle>
        <CardDescription>
          ใช้สำหรับรูปประจำตัวและไฟล์แนบหนังสือเข้า ระบบจะหยุดรับไฟล์ใหม่เมื่อพื้นที่ว่างต่ำกว่า 30 GB
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 pt-5 sm:grid-cols-3 sm:items-center">
        <div>
          <p className="text-xs text-muted-foreground">สถานะ</p>
          <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", statusClass)}>
            {health.status === "ready" ? <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> : <AlertTriangle className="mr-1 h-3.5 w-3.5" />}
            {statusLabel}
          </span>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">พื้นที่ว่าง</p>
          <p className="mt-1 text-lg font-semibold">{formatStorageBytes(health.freeBytes)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">พื้นที่ทั้งหมด</p>
          <p className="mt-1 text-lg font-semibold">{formatStorageBytes(health.totalBytes)}</p>
        </div>
        {health.status !== "ready" ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-3">
            ตรวจสอบพื้นที่จัดเก็บบนเครื่อง VPS และสำรองไฟล์ก่อนลบข้อมูล หากสถานะนี้คงอยู่ การอัปโหลดไฟล์ใหม่จะถูกปฏิเสธเพื่อป้องกันระบบเต็ม
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

async function getHealthData(page: number) {
  const storageHealth = await getUploadStorageHealth();
  const [[activeYearRow]] = await db.execute<RowDataPacket[]>(
    `SELECT id,name FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const activeYearId = Number(activeYearRow?.id ?? 0);

  const [metricsRows] = await db.execute<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM students WHERE deleted_at IS NULL AND (current_status_code='studying' OR (current_status_code IS NULL AND status='กำลังศึกษา'))) active_students,
       (SELECT COUNT(*) FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','executive','trainee') AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน') active_staff,
       (SELECT COUNT(*) FROM classrooms WHERE academic_year_id=:activeYearId) classrooms,
       (SELECT COUNT(*) FROM classroom_advisors ca INNER JOIN classrooms c ON c.id=ca.classroom_id WHERE c.academic_year_id=:activeYearId) advisors`,
    { activeYearId },
  );

  let dangerCount = 1;
  let issues: Issue[] = [];
  let safePage = 1;
  let totalIssues = 1;
  let warningCount = 0;

  if (activeYearId) {
    const [summaryRows] = await db.execute<RowDataPacket[]>(
      `SELECT COUNT(*) total,
              COALESCE(SUM(severity='danger'),0) danger_count,
              COALESCE(SUM(severity='warning'),0) warning_count
       FROM (${activeYearIssueSql}) issues`,
      { activeYearId },
    );
    totalIssues = Number(summaryRows[0]?.total ?? 0);
    dangerCount = Number(summaryRows[0]?.danger_count ?? 0);
    warningCount = Number(summaryRows[0]?.warning_count ?? 0);
    safePage = clampPage(page, totalIssues, PAGE_SIZE);
    const offset = pageOffset(safePage, PAGE_SIZE);
    [issues] = await db.execute<Issue[]>(
      `SELECT issue_type,category,ref_id,title,detail,severity,action_href,action_label
       FROM (${activeYearIssueSql}) issues
       ORDER BY severity_rank,category,issue_type,title
       LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
      { activeYearId },
    );
  } else {
    issues = [{
      action_href: "/admin/academic-year",
      action_label: "จัดการปีการศึกษา",
      category: "ปีการศึกษา",
      detail: "ยังไม่มีปีการศึกษาที่ตั้งเป็น active ระบบรายวันจะอ้างอิงข้อมูลไม่ได้",
      issue_type: "active_year_required",
      ref_id: null,
      severity: "danger",
      title: "ยังไม่มีปีการศึกษาที่ใช้งานอยู่",
    } as Issue];
  }
  const metrics: Metric[] = [
    { count: Number(metricsRows[0]?.active_students ?? 0), label: "นักเรียนกำลังศึกษา", tone: "ok" },
    { count: Number(metricsRows[0]?.active_staff ?? 0), label: "บุคลากรปฏิบัติงาน", tone: "ok" },
    { count: Number(metricsRows[0]?.classrooms ?? 0), label: "ห้องเรียนปีปัจจุบัน", tone: "ok" },
    { count: dangerCount, label: "เรื่องที่ต้องแก้ก่อนใช้งาน", tone: dangerCount ? "danger" : "ok" },
    { count: warningCount, label: "เรื่องที่ควรตรวจสอบ", tone: warningCount ? "warning" : "ok" },
  ];

  return {
    activeYearName: activeYearRow?.name ? String(activeYearRow.name) : "-",
    issues,
    metrics,
    page: safePage,
    storageHealth,
    totalIssues,
  };
}

export default async function DataHealthPage({ searchParams }: DataHealthPageProps) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const { activeYearName, issues, metrics, page, storageHealth, totalIssues } = await getHealthData(requestedPage);
  const pendingCleanup = await pendingUploadCleanupCount();

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/people">เปิดทะเบียนกลาง</Link>
          </Button>
        }
        description={`ปีที่ตรวจ: ${activeYearName} · ใช้เช็คก่อนเปิดใช้งานรายวันหรือก่อนสรุปรายงานผู้บริหาร`}
        eyebrow="คุณภาพข้อมูล"
        title="ตรวจสุขภาพข้อมูล"
      />

      <MetricStrip
        className="lg:grid-cols-5"
        items={metrics.map((metric) => ({
          icon: metric.tone === "danger" ? ShieldAlert : metric.tone === "warning" ? AlertTriangle : CheckCircle2,
          label: metric.label,
          value: metric.count,
        }))}
      />

      <StorageHealthCard health={storageHealth} />
{pendingCleanup > 0 ? <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950"><h2 className="font-semibold">ไฟล์รอลบถาวร {pendingCleanup} รายการ</h2><p className="my-3 text-sm">รายการหนังสือถูกลบแล้ว แต่ไฟล์บางส่วนยังค้าง ระบบจะลองลบอีกครั้งในการตรวจสุขภาพประจำวัน หรือกดตรวจตอนนี้ได้</p><InlineActionForm refreshOnSuccess action={retryUploadCleanup}><SubmitButton pendingText="กำลังตรวจไฟล์..." variant="outline">ลองลบไฟล์ที่ค้างอีกครั้ง</SubmitButton></InlineActionForm></section> : null}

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
          <div className="hidden md:block">
            <Table className="min-w-[980px]" scrollLabel="รายการปัญหาคุณภาพข้อมูล">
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
