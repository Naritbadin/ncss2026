import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseZap,
  ExternalLink,
  HardDrive,
  GraduationCap,
  ShieldAlert,
  UserRoundCheck,
} from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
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
  href?: string;
  label: string;
  severityFilter?: "danger" | "warning";
  tone: "ok" | "warning" | "danger";
  unit: string;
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
  searchParams?: Promise<{
    category?: string;
    issueType?: string;
    page?: string;
    severity?: string;
  }>;
};

const PAGE_SIZE = 25;
const STAFF_ISSUE_TYPES = [
  {
    key: "staff_without_profile",
    label: "ยังไม่มีแฟ้มบุคลากร",
  },
  {
    key: "staff_without_prefix",
    label: "ยังไม่เลือกคำนำหน้า",
  },
  {
    key: "staff_without_position",
    label: "ยังไม่เลือกตำแหน่ง",
  },
  {
    key: "staff_without_department",
    label: "ยังไม่เลือกหน่วยงาน",
  },
] as const;
const STUDENT_ISSUE_TYPES = [
  { key: "student_without_enrollment", label: "ไม่มีทะเบียนเรียนปีปัจจุบัน" },
  { key: "student_enrollment_status_mismatch", label: "สถานะนักเรียนกับทะเบียนเรียนไม่ตรงกัน" },
  { key: "student_inactive_with_active_enrollment", label: "พ้นสภาพแล้วแต่ยังอยู่ในห้องปัจจุบัน" },
  { key: "student_enrollment_room_year_mismatch", label: "ห้องเรียนไม่ตรงปีการศึกษา" },
  { key: "student_without_number", label: "ยังไม่มีเลขที่ในห้อง" },
  { key: "student_without_birth_date", label: "ยังไม่มีวันเกิด" },
  { key: "active_student_locked_account", label: "บัญชีถูกล็อก" },
  { key: "student_without_prefix", label: "คำนำหน้ายังไม่เชื่อมข้อมูลหลัก" },
  { key: "student_without_guardian", label: "ยังไม่มีข้อมูลผู้ปกครอง" },
  { key: "student_without_address", label: "ยังไม่มีที่อยู่" },
  { key: "student_incomplete_address", label: "ที่อยู่ยังไม่ครบ" },
] as const;

type HealthFilters = {
  category: string;
  issueType: string;
  severity: "" | Issue["severity"];
};

type IssueSummary = RowDataPacket & {
  category: string;
  count: number;
  issue_type: string;
  severity: Issue["severity"];
};

function healthFilters(params: Awaited<DataHealthPageProps["searchParams"]>): HealthFilters {
  return {
    category: String(params?.category ?? "").trim().slice(0, 40),
    issueType: String(params?.issueType ?? "").trim().slice(0, 80),
    severity: params?.severity === "danger" || params?.severity === "warning"
      ? params.severity
      : "",
  };
}

function dataHealthHref(
  params: Awaited<DataHealthPageProps["searchParams"]>,
  updates: Partial<Record<"category" | "issueType" | "page" | "severity", string | null>>,
) {
  const query = new URLSearchParams();
  for (const key of ["category", "issueType", "severity"] as const) {
    const value = updates[key] === undefined ? params?.[key] : updates[key];
    if (value) query.set(key, value);
  }
  const page = updates.page === undefined ? params?.page : updates.page;
  if (page && page !== "1") query.set("page", page);
  const suffix = query.toString();
  return suffix ? `/admin/data-health?${suffix}` : "/admin/data-health";
}

const activeYearIssueSql = `
  SELECT 'student_without_enrollment' issue_type,'นักเรียน' category,s.id ref_id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname) title,
         'นักเรียนสถานะกำลังศึกษา แต่ยังไม่มีห้องในปีปัจจุบัน' detail,
         'danger' severity,1 severity_rank,
         CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-classroom-form') action_href,
         'จัดการทะเบียนเรียน' action_label
  FROM students s
  LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:activeYearId
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND se.id IS NULL

  UNION ALL
  SELECT 'student_without_birth_date','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'ยังไม่มีวันเกิด จึงไม่สามารถใช้รหัสผ่านวันเกิดเพื่อเข้าสู่ระบบได้',
         'danger',1,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form:registration'),
         'เพิ่มวันเกิด'
  FROM students s
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND s.birth_date IS NULL

  UNION ALL
  SELECT 'active_student_locked_account','บัญชี',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'นักเรียนกำลังศึกษา แต่บัญชีถูกล็อกอยู่',
         'danger',1,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form'),
         'ตรวจสถานะนักเรียน'
  FROM students s
  INNER JOIN student_accounts sa ON sa.student_id=s.id AND sa.locked_at IS NOT NULL
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))

  UNION ALL
  SELECT 'student_enrollment_status_mismatch','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         CONCAT('นักเรียนกำลังศึกษา แต่ทะเบียนเรียนปีปัจจุบันเป็นสถานะ ',COALESCE(se.status,'-')),
         'danger',1,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-classroom-form'),
         'ตรวจทะเบียนเรียน'
  FROM students s
  INNER JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:activeYearId
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND COALESCE(se.status,'')<>'กำลังศึกษา'

  UNION ALL
  SELECT 'student_inactive_with_active_enrollment','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         CONCAT('สถานะนักเรียน ',COALESCE(rss.name_th,s.status,'-'),' แต่ทะเบียนเรียนปีปัจจุบันยังเป็นกำลังศึกษา'),
         'danger',1,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form:registration'),
         'ตรวจสถานะนักเรียน'
  FROM student_enrollments se
  INNER JOIN students s ON s.id=se.student_id
  LEFT JOIN ref_student_statuses rss ON rss.code=s.current_status_code
  WHERE se.academic_year_id=:activeYearId AND se.status='กำลังศึกษา'
    AND s.deleted_at IS NULL
    AND NOT (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))

  UNION ALL
  SELECT 'student_enrollment_room_year_mismatch','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         CONCAT('ทะเบียนเรียนปีปัจจุบัน ',ay.name,' แต่ห้อง ',c.name,' อยู่ปี ',room_year.name),
         'danger',1,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-classroom-form'),
         'ตรวจห้องเรียน'
  FROM student_enrollments se
  INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
  INNER JOIN academic_years ay ON ay.id=se.academic_year_id
  INNER JOIN classrooms c ON c.id=se.classroom_id
  INNER JOIN academic_years room_year ON room_year.id=c.academic_year_id
  WHERE se.academic_year_id=:activeYearId
    AND c.academic_year_id<>se.academic_year_id

  UNION ALL
  SELECT 'student_without_prefix','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         CONCAT('คำนำหน้าเดิม: ',COALESCE(NULLIF(TRIM(s.prefix),''),'-'),' · ยังไม่ได้เชื่อมข้อมูลหลัก'),
         'danger',1,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form:registration'),
         'ตรวจคำนำหน้า'
  FROM students s
  LEFT JOIN ref_prefixes rp ON rp.id=s.prefix_id AND rp.is_active=TRUE AND rp.person_type IN ('student','all')
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND rp.id IS NULL

  UNION ALL
  SELECT 'student_without_guardian','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'ยังไม่มีข้อมูลผู้ปกครองสำหรับติดต่อ',
         'warning',2,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form:parents'),
         'เพิ่มผู้ปกครอง'
  FROM students s
  LEFT JOIN student_parent_mappings spm ON spm.student_id=s.id AND spm.relationship_type='ผู้ปกครอง'
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND spm.student_id IS NULL

  UNION ALL
  SELECT 'student_without_address','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'ยังไม่มีทั้งที่อยู่ตามทะเบียนบ้านและที่อยู่ปัจจุบัน',
         'warning',2,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form:addresses'),
         'เพิ่มที่อยู่'
  FROM students s
  LEFT JOIN student_addresses sa ON sa.student_id=s.id
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
  GROUP BY s.id,s.student_code,s.prefix,s.firstname,s.lastname
  HAVING COUNT(sa.id)=0

  UNION ALL
  SELECT 'student_incomplete_address','นักเรียน',s.id,
         CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname),
         'ที่อยู่ที่บันทึกยังขาดบ้านเลขที่ ตำบล อำเภอ หรือจังหวัด',
         'warning',2,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-profile-form:addresses'),
         'ตรวจที่อยู่'
  FROM students s
  INNER JOIN student_addresses sa ON sa.student_id=s.id
  WHERE s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
    AND (NULLIF(TRIM(sa.house_no),'') IS NULL OR sa.province_id IS NULL OR sa.district_id IS NULL OR sa.subdistrict_id IS NULL)
  GROUP BY s.id,s.student_code,s.prefix,s.firstname,s.lastname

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
         'warning',2,CONCAT('/admin/master-data?tab=classrooms&classroomId=',c.id,'#classroom-advisors'),
         'จัดการที่ปรึกษา'
  FROM classrooms c
  LEFT JOIN classroom_advisors ca ON ca.classroom_id=c.id
  WHERE c.academic_year_id=:activeYearId AND ca.id IS NULL

  UNION ALL
  SELECT 'classroom_advisor_primary_invalid','ห้องเรียน',c.id,c.name,
         CONCAT('มีครูที่ปรึกษา ',COUNT(*),' คน แต่กำหนดครูที่ปรึกษาหลัก ',SUM(CASE WHEN ca.is_primary=TRUE THEN 1 ELSE 0 END),' คน'),
         'danger',1,CONCAT('/admin/master-data?tab=classrooms&classroomId=',c.id,'#classroom-advisors'),
         'เลือกครูที่ปรึกษาหลัก'
  FROM classrooms c
  INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
  WHERE c.academic_year_id=:activeYearId
  GROUP BY c.id,c.name
  HAVING SUM(CASE WHEN ca.is_primary=TRUE THEN 1 ELSE 0 END)<>1
     OR SUM(CASE WHEN ca.is_primary IS NULL OR ca.is_primary NOT IN (0,1) THEN 1 ELSE 0 END)>0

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
         'warning',2,CONCAT('/people/students/',s.id,'?returnTo=%2Fadmin%2Fdata-health#student-classroom-form'),
         'กำหนดเลขที่'
  FROM student_enrollments se
  INNER JOIN students s ON s.id=se.student_id
  INNER JOIN classrooms c ON c.id=se.classroom_id
  WHERE se.academic_year_id=:activeYearId
    AND se.status='กำลังศึกษา' AND se.student_number IS NULL AND s.deleted_at IS NULL
    AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))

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
  SELECT 'staff_without_prefix','บุคลากร',u.id,
         CONCAT(COALESCE(t.prefix,''),t.firstname,' ',t.lastname),
         'แฟ้มบุคลากรยังไม่ได้เชื่อมคำนำหน้าจากข้อมูลหลัก จึงบันทึกข้อมูลฉบับเต็มไม่ได้',
         'danger',1,CONCAT('/people/staff/',u.id,'?returnTo=%2Fadmin%2Fdata-health#staff-profile-form'),
         'เลือกคำนำหน้า'
  FROM teachers t
  INNER JOIN users u ON u.id=t.user_id AND u.deleted_at IS NULL
  LEFT JOIN ref_prefixes rp ON rp.id=t.prefix_id AND rp.is_active=TRUE
  WHERE t.deleted_at IS NULL
    AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
    AND rp.id IS NULL

  UNION ALL
  SELECT 'staff_without_position','บุคลากร',u.id,
         CONCAT(COALESCE(t.prefix,''),t.firstname,' ',t.lastname),
         CONCAT(
           'ยังไม่ได้เลือกตำแหน่งจากข้อมูลหลัก',
           CASE
             WHEN t.position_name IS NOT NULL AND t.position_name<>'' THEN CONCAT(' · ข้อมูลเดิม: ',t.position_name)
             ELSE ''
           END
         ),
         'danger',1,CONCAT('/people/staff/',u.id,'?returnTo=%2Fadmin%2Fdata-health#staff-profile-form'),
         'เลือกตำแหน่ง'
  FROM teachers t
  INNER JOIN users u ON u.id=t.user_id AND u.deleted_at IS NULL
  LEFT JOIN staff_positions sp ON sp.id=t.position_id
  WHERE t.deleted_at IS NULL
    AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
    AND sp.id IS NULL

  UNION ALL
  SELECT 'staff_without_department','บุคลากร',t.id,
         CONCAT(COALESCE(t.prefix,''),t.firstname,' ',t.lastname),
         'บุคลากรปฏิบัติงานอยู่ แต่ยังไม่มีกลุ่มสาระ/ฝ่ายหลัก',
         'warning',2,CONCAT('/people/staff/',u.id,'?returnTo=%2Fadmin%2Fdata-health#staff-profile-form'),
         'เลือกหน่วยงาน'
  FROM teachers t
  INNER JOIN users u ON u.id=t.user_id AND u.deleted_at IS NULL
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
        "inline-flex min-h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        severity === "danger"
          ? "bg-red-50 text-red-700 ring-red-100"
          : "bg-amber-50 text-amber-700 ring-amber-100",
      )}
    >
      {severity === "danger" ? <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
      {severity === "danger" ? "ต้องแก้ก่อนใช้งาน" : "ควรตรวจสอบ"}
    </span>
  );
}

function summaryCount(
  summaries: IssueSummary[],
  predicate: (summary: IssueSummary) => boolean,
) {
  return summaries
    .filter(predicate)
    .reduce((sum, summary) => sum + Number(summary.count), 0);
}

function StaffDataHealthQueue({
  params,
  summaries,
}: {
  params: Awaited<DataHealthPageProps["searchParams"]>;
  summaries: IssueSummary[];
}) {
  const staffTotal = summaryCount(summaries, (summary) => summary.category === "บุคลากร");

  return (
    <Card className="scroll-mt-28 overflow-hidden" id="staff-data-health">
      <CardHeader className="border-b bg-surface-strong/70">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
              <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
            <CardTitle>ความพร้อมข้อมูลบุคลากร</CardTitle>
            <CardDescription className="mt-1">
              แยกรายการที่ทำให้แฟ้มบุคลากรบันทึกไม่ครบ กดแต่ละหัวข้อเพื่อเปิดคิวแก้ไข
            </CardDescription>
            </div>
          </div>
          <span
            className={cn(
              "inline-flex min-h-8 w-fit items-center rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
              staffTotal
                ? "bg-amber-50 text-amber-800 ring-amber-200"
                : "bg-emerald-50 text-emerald-700 ring-emerald-200",
            )}
          >
            {staffTotal ? `รอตรวจ ${staffTotal} รายการ` : "ข้อมูลหลักครบ"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        {staffTotal ? (
          <div className="divide-y">
            {STAFF_ISSUE_TYPES.map((issue) => {
              const count = summaryCount(summaries, (summary) => summary.issue_type === issue.key);
              const selected = params?.issueType === issue.key;
              return (
                <div
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  key={issue.key}
                >
                  <div className="min-w-0">
                    <p className="font-medium">{issue.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span className="tabular-nums">{count ? `พบบุคลากร ${count.toLocaleString("th-TH")} รายการ` : "ไม่พบรายการที่ต้องแก้"}</span>
                    </p>
                  </div>
                  <Button
                    asChild
                    className="w-full sm:w-auto"
                    size="sm"
                    variant={selected ? "default" : "outline"}
                  >
                    <Link
                      href={dataHealthHref(params, {
                        category: "บุคลากร",
                        issueType: issue.key,
                        page: null,
                      })}
                    >
                      {selected ? "กำลังแสดงรายการนี้" : "เปิดรายการ"}
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            className="border-0"
            icon={CheckCircle2}
            title="ข้อมูลหลักของบุคลากรครบ"
            description="ไม่พบบุคลากรที่ขาดแฟ้ม คำนำหน้า ตำแหน่ง หรือหน่วยงาน"
          />
        )}
      </CardContent>
    </Card>
  );
}

function StudentDataHealthQueue({
  params,
  summaries,
}: {
  params: Awaited<DataHealthPageProps["searchParams"]>;
  summaries: IssueSummary[];
}) {
  const issueCount = summaryCount(
    summaries,
    (summary) => STUDENT_ISSUE_TYPES.some((issue) => issue.key === summary.issue_type),
  );

  return (
    <Card className="scroll-mt-28 overflow-hidden" id="student-data-health">
      <CardHeader className="border-b bg-surface-strong/70">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
            <CardTitle>ความพร้อมข้อมูลนักเรียน</CardTitle>
            <CardDescription className="mt-1">
              ตรวจทะเบียนเรียน ตัวตน และข้อมูลติดต่อของนักเรียนที่กำลังศึกษา · หนึ่งคนอาจมีหลายรายการ
            </CardDescription>
            </div>
          </div>
          <span
            className={cn(
              "inline-flex min-h-8 w-fit items-center rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
              issueCount
                ? "bg-amber-50 text-amber-800 ring-amber-200"
                : "bg-emerald-50 text-emerald-700 ring-emerald-200",
            )}
          >
            {issueCount ? `รอตรวจ ${issueCount} รายการ` : "ไม่พบรายการที่ต้องแก้"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        {issueCount ? (
          <div className="grid divide-y md:grid-cols-2 md:divide-y-0">
            {STUDENT_ISSUE_TYPES.map((issue) => {
              const count = summaryCount(summaries, (summary) => summary.issue_type === issue.key);
              if (!count) return null;
              const selected = params?.issueType === issue.key;
              return (
                <div
                  className="flex min-w-0 items-center justify-between gap-3 border-b px-5 py-3.5 md:odd:border-r"
                  key={issue.key}
                >
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{issue.label}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{count.toLocaleString("th-TH")} รายการ</p>
                  </div>
                  <Button asChild className="shrink-0" size="sm" variant={selected ? "default" : "outline"}>
                    <Link href={dataHealthHref(params, {
                      category: issue.key === "active_student_locked_account" ? "บัญชี" : "นักเรียน",
                      issueType: issue.key,
                      page: null,
                    })}>
                      {selected ? "กำลังแสดง" : "เปิดรายการ"}
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            className="border-0"
            icon={CheckCircle2}
            title="ไม่พบปัญหาตามชุดตรวจนักเรียน"
            description="บัญชีนักเรียนจะถูกสร้างเมื่อเข้าใช้ครั้งแรก และที่อยู่ปัจจุบันแยกต่างหากไม่ใช่ข้อมูลบังคับ"
          />
        )}
      </CardContent>
    </Card>
  );
}

function HealthIssueFilters({
  params,
  summaries,
}: {
  params: Awaited<DataHealthPageProps["searchParams"]>;
  summaries: IssueSummary[];
}) {
  const categories = Array.from(new Set(summaries.map((summary) => summary.category)))
    .map((category) => ({
      count: summaryCount(summaries, (summary) => summary.category === category),
      label: category,
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "th"));
  const hasFilters = Boolean(params?.category || params?.issueType || params?.severity);

  return (
    <div className="space-y-3 border-b bg-surface-strong px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-medium">กลุ่มข้อมูล</span>
        <Button asChild size="sm" variant={!params?.category && !params?.issueType ? "default" : "outline"}>
          <Link href={dataHealthHref(params, { category: null, issueType: null, page: null })}>
            ทั้งหมด
          </Link>
        </Button>
        {categories.map((category) => (
          <Button
            asChild
            key={category.label}
            size="sm"
            variant={params?.category === category.label && !params?.issueType ? "default" : "outline"}
          >
            <Link
              href={dataHealthHref(params, {
                category: category.label,
                issueType: null,
                page: null,
              })}
            >
              <span>{category.label}</span> <span className="tabular-nums opacity-80">{category.count.toLocaleString("th-TH")}</span>
            </Link>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-medium">ระดับ</span>
        <Button asChild size="sm" variant={!params?.severity ? "default" : "outline"}>
          <Link href={dataHealthHref(params, { page: null, severity: null })}>ทุกระดับ</Link>
        </Button>
        <Button asChild size="sm" variant={params?.severity === "danger" ? "default" : "outline"}>
          <Link href={dataHealthHref(params, { page: null, severity: "danger" })}>ต้องแก้ก่อนใช้งาน</Link>
        </Button>
        <Button asChild size="sm" variant={params?.severity === "warning" ? "default" : "outline"}>
          <Link href={dataHealthHref(params, { page: null, severity: "warning" })}>ควรตรวจสอบ</Link>
        </Button>
        {hasFilters ? (
          <Button asChild size="sm" variant="ghost">
            <Link href="/admin/data-health">ล้างตัวกรอง</Link>
          </Button>
        ) : null}
      </div>
    </div>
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
  const barClass = health.status === "ready"
    ? "bg-emerald-600"
    : health.status === "low_space"
      ? "bg-amber-500"
      : "bg-destructive";
  const usedPercent = health.totalBytes && health.freeBytes !== null && health.totalBytes > 0
    ? Math.min(100, Math.max(0, Math.round(((health.totalBytes - health.freeBytes) / health.totalBytes) * 100)))
    : null;

  return (
    <Card className="scroll-mt-28 overflow-hidden" id="storage-health">
      <CardHeader className="border-b bg-surface-strong/70">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
            <HardDrive className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <CardTitle>พื้นที่จัดเก็บไฟล์</CardTitle>
            <CardDescription className="mt-1">
              ใช้สำหรับรูปประจำตัวและไฟล์แนบหนังสือเข้า ระบบจะหยุดรับไฟล์ใหม่เมื่อพื้นที่ว่างต่ำกว่า 30 GB
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        <div>
          <p className="text-xs text-muted-foreground">สถานะ</p>
          <span className={cn("mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", statusClass)}>
            {health.status === "ready" ? <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> : <AlertTriangle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />}
            {statusLabel}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted-foreground">พื้นที่ว่าง</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatStorageBytes(health.freeBytes)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">พื้นที่ทั้งหมด</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatStorageBytes(health.totalBytes)}</p>
          </div>
        </div>
        {usedPercent !== null ? (
          <div className="space-y-1.5">
            <div aria-label={`ใช้งานแล้ว ${usedPercent} เปอร์เซ็นต์`} className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemax={100} aria-valuemin={0} aria-valuenow={usedPercent}>
              <div className={cn("h-full rounded-full transition-[width]", barClass)} style={{ width: `${usedPercent}%` }} />
            </div>
            <p className="text-xs tabular-nums text-muted-foreground">
              ใช้งานแล้ว {usedPercent}% · ว่าง {formatStorageBytes(health.freeBytes)}
            </p>
          </div>
        ) : null}
        {health.status !== "ready" ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            ตรวจสอบพื้นที่จัดเก็บบนเครื่อง VPS และสำรองไฟล์ก่อนลบข้อมูล หากสถานะนี้คงอยู่ การอัปโหลดไฟล์ใหม่จะถูกปฏิเสธเพื่อป้องกันระบบเต็ม
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

async function getHealthData(page: number, filters: HealthFilters) {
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
  let issueSummaries: IssueSummary[] = [];
  let safePage = 1;
  let totalIssues = 1;
  let warningCount = 0;

  if (activeYearId) {
    [issueSummaries] = await db.execute<IssueSummary[]>(
      `SELECT category,issue_type,severity,COUNT(*) count
       FROM (${activeYearIssueSql}) issues
       GROUP BY category,issue_type,severity`,
      { activeYearId },
    );
    const allIssueCount = issueSummaries.reduce((sum, row) => sum + Number(row.count), 0);
    dangerCount = issueSummaries
      .filter((row) => row.severity === "danger")
      .reduce((sum, row) => sum + Number(row.count), 0);
    warningCount = issueSummaries
      .filter((row) => row.severity === "warning")
      .reduce((sum, row) => sum + Number(row.count), 0);
    const scopedSummaries = issueSummaries.filter((row) => (
      (!filters.category || row.category === filters.category)
      && (!filters.issueType || row.issue_type === filters.issueType)
      && (!filters.severity || row.severity === filters.severity)
    ));
    totalIssues = scopedSummaries.reduce((sum, row) => sum + Number(row.count), 0);
    safePage = clampPage(page, totalIssues, PAGE_SIZE);
    const offset = pageOffset(safePage, PAGE_SIZE);
    const conditions = [
      filters.category ? "category=:category" : "",
      filters.issueType ? "issue_type=:issueType" : "",
      filters.severity ? "severity=:severity" : "",
    ].filter(Boolean);
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    [issues] = await db.execute<Issue[]>(
      `SELECT issue_type,category,ref_id,title,detail,severity,action_href,action_label
       FROM (${activeYearIssueSql}) issues
       ${where}
       ORDER BY severity_rank,category,issue_type,title
       LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
      {
        activeYearId,
        category: filters.category,
        issueType: filters.issueType,
        severity: filters.severity,
      },
    );
    if (!conditions.length) totalIssues = allIssueCount;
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
    { count: Number(metricsRows[0]?.active_students ?? 0), label: "นักเรียนกำลังศึกษา", tone: "ok", unit: "คน" },
    { count: Number(metricsRows[0]?.active_staff ?? 0), label: "บุคลากรปฏิบัติงาน", tone: "ok", unit: "คน" },
    { count: Number(metricsRows[0]?.classrooms ?? 0), label: "ห้องเรียนปีปัจจุบัน", tone: "ok", unit: "ห้อง" },
    {
      count: dangerCount,
      href: dangerCount ? "/admin/data-health?severity=danger#health-issues" : undefined,
      label: "เรื่องที่ต้องแก้ก่อนใช้งาน",
      severityFilter: "danger",
      tone: dangerCount ? "danger" : "ok",
      unit: "รายการ",
    },
    {
      count: warningCount,
      href: warningCount ? "/admin/data-health?severity=warning#health-issues" : undefined,
      label: "เรื่องที่ควรตรวจสอบ",
      severityFilter: "warning",
      tone: warningCount ? "warning" : "ok",
      unit: "รายการ",
    },
  ];

  return {
    activeYearName: activeYearRow?.name ? String(activeYearRow.name) : "-",
    issueSummaries,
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
  const filters = healthFilters(params);
  const requestedPage = pageParam(params?.page);
  const {
    activeYearName,
    issueSummaries,
    issues,
    metrics,
    page,
    storageHealth,
    totalIssues,
  } = await getHealthData(requestedPage, filters);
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
        title="ตรวจสุขภาพข้อมูล"
      />

      <MetricStrip
        className="lg:grid-cols-5"
        items={metrics.map((metric) => ({
          active: Boolean(metric.severityFilter && filters.severity === metric.severityFilter),
          href: metric.href,
          icon: metric.tone === "danger" ? ShieldAlert : metric.tone === "warning" ? AlertTriangle : CheckCircle2,
          label: metric.label,
          tone: metric.tone === "danger" ? "danger" : metric.tone === "warning" ? "warning" : "success",
          unit: metric.unit,
          value: metric.count.toLocaleString("th-TH"),
        }))}
      />

      <SectionNav
        items={[
          { href: "#staff-data-health", label: "บุคลากร" },
          { href: "#student-data-health", label: "นักเรียน" },
          { href: "#storage-health", label: "พื้นที่จัดเก็บ" },
          { href: "#health-issues", label: "รายการตรวจสอบ" },
        ]}
        label="หมวดตรวจสุขภาพข้อมูล"
      />

      <div className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr] xl:items-start">
        <StaffDataHealthQueue params={params} summaries={issueSummaries} />
        <StorageHealthCard health={storageHealth} />
      </div>
      <StudentDataHealthQueue params={params} summaries={issueSummaries} />
      {pendingCleanup > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
          <h2 className="font-semibold">ไฟล์รอลบถาวร {pendingCleanup} รายการ</h2>
          <p className="my-3 text-sm">
            รายการหนังสือถูกลบแล้ว แต่ไฟล์บางส่วนยังค้าง ระบบจะลองลบอีกครั้งในการตรวจสุขภาพประจำวัน หรือกดตรวจตอนนี้ได้
          </p>
          <InlineActionForm action={retryUploadCleanup} refreshOnSuccess>
            <SubmitButton pendingText="กำลังตรวจไฟล์..." variant="outline">
              ลองลบไฟล์ที่ค้างอีกครั้ง
            </SubmitButton>
          </InlineActionForm>
        </section>
      ) : null}

      <Card className="scroll-mt-28 overflow-hidden" id="health-issues">
        <CardHeader className="border-b bg-surface-strong/70">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
              <DatabaseZap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <CardTitle>รายการที่ควรตรวจสอบ</CardTitle>
              <CardDescription className="mt-1">
                ระบบแสดงเฉพาะรายการที่มีผลต่อการใช้งานจริง เช่น เช็คชื่อไม่ได้ รายงานผิด หรือข้อมูลผู้ใช้ไม่ครบ
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <HealthIssueFilters params={params} summaries={issueSummaries} />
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
                          "inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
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
