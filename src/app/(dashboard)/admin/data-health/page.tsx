import type { RowDataPacket } from "mysql2";
import { AlertTriangle, CheckCircle2, DatabaseZap } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

type Metric = {
  count: number;
  label: string;
  tone: "ok" | "warning";
};

type Issue = RowDataPacket & {
  issue_type: string;
  ref_id: number | string | null;
  title: string;
  detail: string;
  severity: "warning" | "danger";
};

function SeverityBadge({ severity }: { severity: Issue["severity"] }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${severity === "danger" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
      {severity === "danger" ? "ต้องแก้" : "ควรตรวจ"}
    </span>
  );
}

function IssueMobileList({ issues }: { issues: Issue[] }) {
  if (!issues.length) {
    return (
      <div className="flex min-h-32 flex-col items-center justify-center p-6 text-center md:hidden">
        <CheckCircle2 className="h-8 w-8 text-[#39766b]" />
        <p className="mt-2 font-medium">ยังไม่พบประเด็นผิดปกติ</p>
        <p className="mt-1 text-sm text-muted-foreground">ชุดตรวจปัจจุบันไม่พบข้อมูลที่ต้องแก้ไข</p>
      </div>
    );
  }

  return (
    <div className="divide-y md:hidden">
      {issues.map((issue, index) => (
        <article className="space-y-2 py-4" key={`${issue.issue_type}-${issue.ref_id}-${index}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{issue.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{issue.detail}</p>
            </div>
            <SeverityBadge severity={issue.severity} />
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <code className="rounded bg-muted px-2 py-1">{issue.issue_type}</code>
            <span className="rounded bg-muted px-2 py-1">อ้างอิง {issue.ref_id ?? "-"}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

async function getHealthData() {
  const [[activeYearRow]] = await db.execute<RowDataPacket[]>(
    `SELECT id,name FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const activeYearId = Number(activeYearRow?.id);

  const [metricsRows] = await db.execute<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM students WHERE deleted_at IS NULL AND (current_status_code='studying' OR (current_status_code IS NULL AND status='กำลังศึกษา'))) active_students,
       (SELECT COUNT(*) FROM users u LEFT JOIN teachers t ON t.user_id=u.id WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','executive') AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน') active_staff,
       (SELECT COUNT(*) FROM classrooms WHERE academic_year_id=:activeYearId) classrooms,
       (SELECT COUNT(*) FROM classroom_advisors ca INNER JOIN classrooms c ON c.id=ca.classroom_id WHERE c.academic_year_id=:activeYearId) advisors`,
    { activeYearId: activeYearId || 0 },
  );

  const [issues] = activeYearId
    ? await db.execute<Issue[]>(
        `SELECT 'student_without_enrollment' issue_type,s.id ref_id,
                CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname) title,
                'นักเรียนสถานะกำลังศึกษา แต่ยังไม่มีห้องในปีปัจจุบัน' detail,
                'danger' severity
         FROM students s
         LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:activeYearId
         WHERE s.deleted_at IS NULL
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
           AND se.id IS NULL
         UNION ALL
         SELECT 'duplicate_student_number' issue_type,c.id ref_id,c.name title,
                CONCAT('เลขที่ ',se.student_number,' ซ้ำ ',COUNT(*),' คน') detail,
                'danger' severity
         FROM student_enrollments se
         INNER JOIN classrooms c ON c.id=se.classroom_id
         WHERE se.academic_year_id=:activeYearId AND se.student_number IS NOT NULL
         GROUP BY c.id,c.name,se.student_number
         HAVING COUNT(*)>1
         UNION ALL
         SELECT 'classroom_without_advisor' issue_type,c.id ref_id,c.name title,
                'ห้องเรียนยังไม่มีครูที่ปรึกษาหลัก' detail,
                'warning' severity
         FROM classrooms c
         LEFT JOIN classroom_advisors ca ON ca.classroom_id=c.id AND ca.is_primary=TRUE
         WHERE c.academic_year_id=:activeYearId AND ca.id IS NULL
         UNION ALL
         SELECT 'inactive_advisor' issue_type,u.id ref_id,
                CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) title,
                CONCAT('ยังเป็นที่ปรึกษา ',c.name,' แต่สถานะบุคลากรคือ ',COALESCE(t.employment_status,'-')) detail,
                'danger' severity
         FROM classroom_advisors ca
         INNER JOIN classrooms c ON c.id=ca.classroom_id
         INNER JOIN users u ON u.id=ca.teacher_user_id
         LEFT JOIN teachers t ON t.user_id=u.id
         WHERE c.academic_year_id=:activeYearId
           AND COALESCE(t.employment_status,'ปฏิบัติงาน')<>'ปฏิบัติงาน'
         UNION ALL
         SELECT 'academic_year_without_term' issue_type,ay.id ref_id,ay.name title,
                'ปีการศึกษานี้ยังไม่มีภาคเรียนครบถ้วน' detail,
                'warning' severity
         FROM academic_years ay
         LEFT JOIN terms t ON t.academic_year_id=ay.id
         GROUP BY ay.id,ay.name
         HAVING COUNT(t.id)<2
         ORDER BY severity,issue_type,title
         LIMIT 300`,
        { activeYearId },
      )
    : [[] as Issue[], []];

  const metrics: Metric[] = [
    { count: Number(metricsRows[0]?.active_students ?? 0), label: "นักเรียนกำลังศึกษา", tone: "ok" },
    { count: Number(metricsRows[0]?.active_staff ?? 0), label: "บุคลากรปฏิบัติงาน", tone: "ok" },
    { count: Number(metricsRows[0]?.classrooms ?? 0), label: "ห้องเรียนปีปัจจุบัน", tone: "ok" },
    { count: issues.length, label: "ประเด็นที่ต้องตรวจ", tone: issues.length ? "warning" : "ok" },
  ];

  return { activeYearName: activeYearRow?.name ? String(activeYearRow.name) : "-", issues, metrics };
}

export default async function DataHealthPage() {
  await requireRole(["admin"]);
  const { activeYearName, issues, metrics } = await getHealthData();

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">คุณภาพข้อมูล</p>
        <h2 className="mt-1 text-2xl font-semibold">ตรวจสุขภาพข้อมูล</h2>
        <p className="mt-1 text-sm text-muted-foreground">ปีที่ตรวจ: {activeYearName} · ใช้เช็คก่อนเปิดใช้งานรายวันหรือก่อนสรุปรายงานผู้บริหาร</p>
      </section>

      <div className="grid gap-4 md:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
              {metric.tone === "ok" ? <CheckCircle2 className="h-8 w-8 text-[#39766b]" /> : <AlertTriangle className="h-8 w-8 text-amber-600" />}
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
          <CardTitle className="flex items-center gap-2"><DatabaseZap className="h-5 w-5" />รายการที่ควรตรวจสอบ</CardTitle>
          <CardDescription>แก้ไขได้จากเมนูทะเบียนกลางหรืองานทะเบียนประจำปีตามประเภทข้อมูล</CardDescription>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <IssueMobileList issues={issues} />
          <div className="hidden md:block">
            <Table className="min-w-[900px]">
              <TableHeader>
                <TableRow>
                  <TableHead>ระดับ</TableHead>
                  <TableHead>ประเภท</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead>รายละเอียด</TableHead>
                  <TableHead>อ้างอิง</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {issues.map((issue, index) => (
                  <TableRow key={`${issue.issue_type}-${issue.ref_id}-${index}`}>
                    <TableCell><SeverityBadge severity={issue.severity} /></TableCell>
                    <TableCell><code className="text-xs">{issue.issue_type}</code></TableCell>
                    <TableCell className="font-medium">{issue.title}</TableCell>
                    <TableCell>{issue.detail}</TableCell>
                    <TableCell>{issue.ref_id ?? "-"}</TableCell>
                  </TableRow>
                ))}
                {!issues.length ? (
                  <TableRow>
                    <TableCell className="py-8 text-center text-muted-foreground" colSpan={5}>ยังไม่พบประเด็นผิดปกติจากชุดตรวจปัจจุบัน</TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
