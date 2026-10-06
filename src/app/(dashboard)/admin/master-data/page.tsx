import Link from "next/link";
import {
  BookOpen,
  BriefcaseBusiness,
  Building2,
  CalendarRange,
  GraduationCap,
  Pencil,
  Plus,
  UsersRound,
  X,
} from "lucide-react";
import type { RowDataPacket } from "mysql2";

import {
  saveAcademicYear,
  saveClassroom,
  saveStaffDepartment,
  saveStaffPosition,
  saveTerm,
  saveWorkGroup,
} from "@/actions/master-data";
import { ClassroomAdvisorManager } from "@/components/classroom-advisor-manager";
import { InlineActionForm } from "@/components/inline-action-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ThaiDateInput } from "@/components/thai-date-input";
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

type StaffDepartment = RowDataPacket & {
  id: number;
  code: string | null;
  name_th: string;
  description: string | null;
  sort_order: number;
  is_active: 0 | 1;
};

type StaffPosition = RowDataPacket & {
  id: number;
  code: string | null;
  name_th: string;
  position_group: string;
  sort_order: number;
  is_active: 0 | 1;
};

type WorkGroup = RowDataPacket & {
  id: number;
  code: string;
  name_th: string;
  description: string | null;
  sort_order: number;
  is_active: 0 | 1;
};

type AcademicYear = RowDataPacket & {
  id: number;
  buddhist_year: number;
  name: string;
  starts_on: string;
  ends_on: string;
  is_active: 0 | 1;
};

type Term = RowDataPacket & {
  id: number;
  academic_year_id: number;
  academic_year_name: string;
  term_no: number;
  starts_on: string;
  ends_on: string;
  is_active: 0 | 1;
};

type Classroom = RowDataPacket & {
  id: number;
  academic_year_id: number;
  academic_year_name: string;
  class_level: string;
  room: number;
  name: string;
};

type SearchParams = {
  classroomId?: string;
  create?: string;
  edit?: string;
  page?: string;
  tab?: string;
};

type Props = {
  searchParams?: Promise<SearchParams>;
};

const PAGE_SIZE = 25;
const MASTER_DATA_PATH = "/admin/master-data";

const masterTabs = [
  {
    key: "years",
    label: "ปีการศึกษา",
    description: "กำหนดชื่อปีการศึกษาและช่วงวันที่ใช้งาน",
  },
  {
    key: "terms",
    label: "ภาคเรียน",
    description: "กำหนดภาคเรียนและช่วงวันที่ภายในปีการศึกษา",
  },
  {
    key: "classrooms",
    label: "ห้องเรียน",
    description: "จัดโครงสร้างระดับชั้นและห้องเรียนในแต่ละปี",
  },
  {
    key: "departments",
    label: "หน่วยงาน",
    description: "จัดกลุ่มงานและกลุ่มสาระของบุคลากร",
  },
  {
    key: "positions",
    label: "ตำแหน่ง",
    description: "กำหนดตำแหน่งและประเภทตำแหน่งบุคลากร",
  },
  {
    key: "work-groups",
    label: "กลุ่มงานหลัก",
    description: "กำหนดกลุ่มเจ้าภาพสำหรับหนังสือเข้าและงานติดตาม",
  },
] as const;

type MasterTab = (typeof masterTabs)[number]["key"];

const positionGroups = [
  { value: "executive", label: "ผู้บริหาร" },
  { value: "teacher", label: "ครู" },
  { value: "support", label: "บุคลากรสนับสนุน" },
  { value: "temporary", label: "ชั่วคราว" },
  { value: "other", label: "อื่น ๆ" },
];

const positionGroupLabels = new Map(
  positionGroups.map((group) => [group.value, group.label]),
);
const classLevels = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"];

function isMasterTab(value?: string): value is MasterTab {
  return masterTabs.some((tab) => tab.key === value);
}

function positiveId(value?: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function masterDataHref({
  create,
  edit,
  page,
  tab,
}: {
  create?: boolean;
  edit?: number;
  page?: number;
  tab: MasterTab;
}) {
  const params = new URLSearchParams({ tab });
  if (page && page > 1) params.set("page", String(page));
  if (create) params.set("create", "1");
  if (edit) params.set("edit", String(edit));
  return `${MASTER_DATA_PATH}?${params.toString()}`;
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

function dateRange(startsOn: string, endsOn: string) {
  return `${formatDate(startsOn)} - ${formatDate(endsOn)}`;
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={
        active
          ? "inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
          : "inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
      }
    >
      {active ? "ใช้งาน" : "ปิดใช้"}
    </span>
  );
}

function ActiveCheckbox({
  defaultChecked = true,
  id,
}: {
  defaultChecked?: boolean;
  id: string;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
      <input
        className="h-4 w-4 rounded border-input accent-brand"
        defaultChecked={defaultChecked}
        id={id}
        name="isActive"
        type="checkbox"
      />
      เปิดใช้งานรายการนี้
    </label>
  );
}

function AcademicYearSelect({
  academicYears,
  defaultValue,
}: {
  academicYears: AcademicYear[];
  defaultValue?: number;
}) {
  return (
    <Select
      defaultValue={defaultValue ? String(defaultValue) : undefined}
      name="academicYearId"
      required
    >
      <option value="">เลือกปีการศึกษา</option>
      {academicYears.map((year) => (
        <option key={year.id} value={year.id}>
          {year.name}
        </option>
      ))}
    </Select>
  );
}

function EditButton({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild size="icon" variant="ghost">
      <Link aria-label={label} href={href} title={label}>
        <Pencil aria-hidden="true" className="h-4 w-4" />
      </Link>
    </Button>
  );
}

function MobileDataRow({
  action,
  description,
  meta,
  status,
  title,
}: {
  action: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  status?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <article className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b p-4 last:border-b-0">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-medium">{title}</h3>
          {status}
        </div>
        {description ? (
          <div className="mt-1 text-sm text-muted-foreground">{description}</div>
        ) : null}
        {meta ? <div className="mt-1 text-xs text-muted-foreground">{meta}</div> : null}
      </div>
      <div className="self-center">{action}</div>
    </article>
  );
}

function EditorPanel({
  children,
  closeHref,
  description,
  title,
}: {
  children: React.ReactNode;
  closeHref: string;
  description: string;
  title: string;
}) {
  return (
    <aside
      aria-labelledby="master-data-editor-title"
      className="campus-sticky-below-shell rounded-lg border bg-card p-5 shadow-sm xl:sticky xl:top-24 xl:self-start"
    >
      <header className="flex items-start justify-between gap-3 border-b pb-4">
        <div>
          <h2 className="font-semibold" id="master-data-editor-title">
            {title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <Button asChild size="icon" variant="ghost">
          <Link aria-label="ปิดแบบฟอร์ม" href={closeHref} title="ปิดแบบฟอร์ม">
            <X aria-hidden="true" className="h-4 w-4" />
          </Link>
        </Button>
      </header>
      <div className="pt-5">{children}</div>
    </aside>
  );
}

function AcademicYearForm({ value }: { value?: AcademicYear }) {
  return (
    <InlineActionForm action={saveAcademicYear} className="grid gap-4">
      {value ? <input name="id" type="hidden" value={value.id} /> : null}
      <FormField label="ปี พ.ศ." required>
        <Input
          defaultValue={value?.buddhist_year}
          inputMode="numeric"
          name="buddhistYear"
          placeholder="2569"
          required
          type="number"
        />
      </FormField>
      <FormField label="ชื่อปีการศึกษา" required>
        <Input defaultValue={value?.name} name="name" placeholder="2569" required />
      </FormField>
      <FormField label="วันเริ่มต้น" required>
        <ThaiDateInput defaultValue={value?.starts_on} name="startsOn" required />
      </FormField>
      <FormField label="วันสิ้นสุด" required>
        <ThaiDateInput defaultValue={value?.ends_on} name="endsOn" required />
      </FormField>
      <SubmitButton pendingText="กำลังบันทึก">
        {value ? "บันทึกการแก้ไข" : "เพิ่มปีการศึกษา"}
      </SubmitButton>
    </InlineActionForm>
  );
}

function TermForm({
  academicYears,
  value,
}: {
  academicYears: AcademicYear[];
  value?: Term;
}) {
  return (
    <InlineActionForm action={saveTerm} className="grid gap-4">
      {value ? <input name="id" type="hidden" value={value.id} /> : null}
      <FormField label="ปีการศึกษา" required>
        <AcademicYearSelect
          academicYears={academicYears}
          defaultValue={value?.academic_year_id}
        />
      </FormField>
      <FormField label="ภาคเรียน" required>
        <Select defaultValue={value?.term_no ?? 1} name="termNo" required>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
        </Select>
      </FormField>
      <FormField label="วันเริ่มต้น" required>
        <ThaiDateInput defaultValue={value?.starts_on} name="startsOn" required />
      </FormField>
      <FormField label="วันสิ้นสุด" required>
        <ThaiDateInput defaultValue={value?.ends_on} name="endsOn" required />
      </FormField>
      <SubmitButton pendingText="กำลังบันทึก">
        {value ? "บันทึกการแก้ไข" : "เพิ่มภาคเรียน"}
      </SubmitButton>
    </InlineActionForm>
  );
}

function ClassroomForm({
  academicYears,
  value,
}: {
  academicYears: AcademicYear[];
  value?: Classroom;
}) {
  return (
    <InlineActionForm action={saveClassroom} className="grid gap-4">
      {value ? <input name="id" type="hidden" value={value.id} /> : null}
      <FormField label="ปีการศึกษา" required>
        <AcademicYearSelect
          academicYears={academicYears}
          defaultValue={value?.academic_year_id}
        />
      </FormField>
      <FormField label="ระดับชั้น" required>
        <Select defaultValue={value?.class_level ?? classLevels[0]} name="classLevel" required>
          {classLevels.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="ห้อง" required>
        <Input
          defaultValue={value?.room}
          inputMode="numeric"
          name="room"
          placeholder="1"
          required
          type="number"
        />
      </FormField>
      <FormField label="ชื่อห้อง" required>
        <Input defaultValue={value?.name} name="name" placeholder="ม.1/1" required />
      </FormField>
      <SubmitButton pendingText="กำลังบันทึก">
        {value ? "บันทึกการแก้ไข" : "เพิ่มห้องเรียน"}
      </SubmitButton>
    </InlineActionForm>
  );
}

function DepartmentForm({ value }: { value?: StaffDepartment }) {
  return (
    <InlineActionForm action={saveStaffDepartment} className="grid gap-4" refreshOnSuccess>
      {value ? <input name="id" type="hidden" value={value.id} /> : null}
      <FormField label="รหัสหน่วยงาน">
        <Input defaultValue={value?.code ?? ""} name="code" placeholder="เช่น ACAD" />
      </FormField>
      <FormField label="ชื่อหน่วยงาน" required>
        <Input defaultValue={value?.name_th} name="nameTh" required />
      </FormField>
      <FormField label="ลำดับการแสดง">
        <Input
          defaultValue={value?.sort_order ?? 100}
          inputMode="numeric"
          name="sortOrder"
          type="number"
        />
      </FormField>
      <FormField label="คำอธิบาย">
        <Input defaultValue={value?.description ?? ""} name="description" />
      </FormField>
      <ActiveCheckbox
        defaultChecked={value ? Boolean(value.is_active) : true}
        id={`department-active-${value?.id ?? "new"}`}
      />
      <SubmitButton pendingText="กำลังบันทึก">
        {value ? "บันทึกการแก้ไข" : "เพิ่มหน่วยงาน"}
      </SubmitButton>
    </InlineActionForm>
  );
}

function PositionForm({ value }: { value?: StaffPosition }) {
  return (
    <InlineActionForm action={saveStaffPosition} className="grid gap-4" refreshOnSuccess>
      {value ? <input name="id" type="hidden" value={value.id} /> : null}
      <FormField label="รหัสตำแหน่ง">
        <Input defaultValue={value?.code ?? ""} name="code" />
      </FormField>
      <FormField label="ชื่อตำแหน่ง" required>
        <Input defaultValue={value?.name_th} name="nameTh" required />
      </FormField>
      <FormField label="ประเภทตำแหน่ง" required>
        <Select
          defaultValue={value?.position_group ?? positionGroups[1].value}
          name="positionGroup"
          required
        >
          {positionGroups.map((group) => (
            <option key={group.value} value={group.value}>
              {group.label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="ลำดับการแสดง">
        <Input
          defaultValue={value?.sort_order ?? 100}
          inputMode="numeric"
          name="sortOrder"
          type="number"
        />
      </FormField>
      <ActiveCheckbox
        defaultChecked={value ? Boolean(value.is_active) : true}
        id={`position-active-${value?.id ?? "new"}`}
      />
      <SubmitButton pendingText="กำลังบันทึก">
        {value ? "บันทึกการแก้ไข" : "เพิ่มตำแหน่ง"}
      </SubmitButton>
    </InlineActionForm>
  );
}

function WorkGroupForm({ value }: { value?: WorkGroup }) {
  return (
    <InlineActionForm action={saveWorkGroup} className="grid gap-4" refreshOnSuccess>
      {value ? <input name="id" type="hidden" value={value.id} /> : null}
      <FormField label="รหัสกลุ่มงาน" required>
        <Input
          defaultValue={value?.code}
          name="code"
          placeholder="เช่น ACADEMIC"
          required
        />
      </FormField>
      <FormField label="ชื่อกลุ่มงาน" required>
        <Input
          defaultValue={value?.name_th}
          name="nameTh"
          placeholder="เช่น บริหารวิชาการ"
          required
        />
      </FormField>
      <FormField label="ลำดับการแสดง">
        <Input
          defaultValue={value?.sort_order ?? 100}
          inputMode="numeric"
          name="sortOrder"
          type="number"
        />
      </FormField>
      <FormField label="คำอธิบาย">
        <Input
          defaultValue={value?.description ?? ""}
          name="description"
          placeholder="ขอบเขตงานที่กลุ่มนี้รับผิดชอบ"
        />
      </FormField>
      <ActiveCheckbox
        defaultChecked={value ? Boolean(value.is_active) : true}
        id={`work-group-active-${value?.id ?? "new"}`}
      />
      <SubmitButton pendingText="กำลังบันทึก">
        {value ? "บันทึกการแก้ไข" : "เพิ่มกลุ่มงาน"}
      </SubmitButton>
    </InlineActionForm>
  );
}

async function getMasterData() {
  const [
    [departments],
    [positions],
    [academicYears],
    [terms],
    [classrooms],
    [workGroups],
  ] = await Promise.all([
    db.execute<StaffDepartment[]>(
      `SELECT id,code,name_th,description,sort_order,is_active
       FROM staff_departments
       ORDER BY sort_order,name_th`,
    ),
    db.execute<StaffPosition[]>(
      `SELECT id,code,name_th,position_group,sort_order,is_active
       FROM staff_positions
       ORDER BY sort_order,name_th`,
    ),
    db.execute<AcademicYear[]>(
      `SELECT id,buddhist_year,name,DATE_FORMAT(starts_on,'%Y-%m-%d') AS starts_on,
              DATE_FORMAT(ends_on,'%Y-%m-%d') AS ends_on,is_active
       FROM academic_years
       ORDER BY buddhist_year DESC`,
    ),
    db.execute<Term[]>(
      `SELECT t.id,t.academic_year_id,ay.name AS academic_year_name,t.term_no,
              DATE_FORMAT(t.starts_on,'%Y-%m-%d') AS starts_on,
              DATE_FORMAT(t.ends_on,'%Y-%m-%d') AS ends_on,t.is_active
       FROM terms t
       INNER JOIN academic_years ay ON ay.id=t.academic_year_id
       ORDER BY ay.buddhist_year DESC,t.term_no`,
    ),
    db.execute<Classroom[]>(
      `SELECT c.id,c.academic_year_id,ay.name AS academic_year_name,c.class_level,c.room,c.name
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id
       ORDER BY ay.buddhist_year DESC,c.class_level,c.room`,
    ),
    db.execute<WorkGroup[]>(
      `SELECT id,code,name_th,description,sort_order,is_active
       FROM work_groups
       ORDER BY sort_order,name_th`,
    ),
  ]);

  return { academicYears, classrooms, departments, positions, terms, workGroups };
}

export default async function MasterDataPage({ searchParams }: Props) {
  await requireRole(["admin"]);
  const params = (await searchParams) ?? {};
  const activeTab: MasterTab = isMasterTab(params.tab) ? params.tab : "years";
  const requestedPage = pageParam(params.page);
  const editId = positiveId(params.edit);
  const isCreating = params.create === "1";
  const initialClassroomId = positiveId(params.classroomId);
  const { academicYears, classrooms, departments, positions, terms, workGroups } =
    await getMasterData();

  const totals: Record<MasterTab, number> = {
    years: academicYears.length,
    terms: terms.length,
    classrooms: classrooms.length,
    departments: departments.length,
    positions: positions.length,
    "work-groups": workGroups.length,
  };
  const total = totals[activeTab];
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const activeTabInfo = masterTabs.find((tab) => tab.key === activeTab) ?? masterTabs[0];
  const closeHref = masterDataHref({ page, tab: activeTab });
  const createHref = masterDataHref({ create: true, page, tab: activeTab });
  const hasEditor = isCreating || editId !== null;

  const visibleYears = academicYears.slice(offset, offset + PAGE_SIZE);
  const visibleTerms = terms.slice(offset, offset + PAGE_SIZE);
  const visibleClassrooms = classrooms.slice(offset, offset + PAGE_SIZE);
  const visibleDepartments = departments.slice(offset, offset + PAGE_SIZE);
  const visiblePositions = positions.slice(offset, offset + PAGE_SIZE);
  const visibleWorkGroups = workGroups.slice(offset, offset + PAGE_SIZE);

  const editYear = editId ? academicYears.find((item) => item.id === editId) : undefined;
  const editTerm = editId ? terms.find((item) => item.id === editId) : undefined;
  const editClassroom = editId ? classrooms.find((item) => item.id === editId) : undefined;
  const editDepartment = editId ? departments.find((item) => item.id === editId) : undefined;
  const editPosition = editId ? positions.find((item) => item.id === editId) : undefined;
  const editWorkGroup = editId ? workGroups.find((item) => item.id === editId) : undefined;

  const editorTitle = isCreating
    ? `เพิ่ม${activeTabInfo.label}`
    : `แก้ไข${activeTabInfo.label}`;

  let editorContent: React.ReactNode = null;
  if (isCreating) {
    if (activeTab === "years") editorContent = <AcademicYearForm />;
    if (activeTab === "terms") {
      editorContent = <TermForm academicYears={academicYears} />;
    }
    if (activeTab === "classrooms") {
      editorContent = <ClassroomForm academicYears={academicYears} />;
    }
    if (activeTab === "departments") editorContent = <DepartmentForm />;
    if (activeTab === "positions") editorContent = <PositionForm />;
    if (activeTab === "work-groups") editorContent = <WorkGroupForm />;
  } else if (editId) {
    if (activeTab === "years" && editYear) {
      editorContent = <AcademicYearForm value={editYear} />;
    }
    if (activeTab === "terms" && editTerm) {
      editorContent = <TermForm academicYears={academicYears} value={editTerm} />;
    }
    if (activeTab === "classrooms" && editClassroom) {
      editorContent = (
        <ClassroomForm academicYears={academicYears} value={editClassroom} />
      );
    }
    if (activeTab === "departments" && editDepartment) {
      editorContent = <DepartmentForm value={editDepartment} />;
    }
    if (activeTab === "positions" && editPosition) {
      editorContent = <PositionForm value={editPosition} />;
    }
    if (activeTab === "work-groups" && editWorkGroup) {
      editorContent = <WorkGroupForm value={editWorkGroup} />;
    }
  }

  if (hasEditor && !editorContent) {
    editorContent = (
      <EmptyState
        action={
          <Button asChild size="sm" variant="outline">
            <Link href={closeHref}>กลับไปรายการ</Link>
          </Button>
        }
        description="รายการอาจถูกลบหรือไม่มีอยู่ในหมวดนี้"
        title="ไม่พบข้อมูลที่ต้องการแก้ไข"
      />
    );
  }

  const listGridClass = hasEditor
    ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]"
    : "grid gap-6";

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/academic-year">
              <CalendarRange aria-hidden="true" className="h-4 w-4" />
              จัดการปีที่ใช้งาน
            </Link>
          </Button>
        }
        description="จัดการรายการอ้างอิงที่ใช้ร่วมกันในระบบ เลือกทำงานทีละหมวดเพื่อลดความซ้ำซ้อนและข้อผิดพลาด"
        title="ข้อมูลหลัก"
      />

      <MetricStrip
        className="md:grid-cols-3 xl:grid-cols-6"
        items={[
          { icon: CalendarRange, label: "ปีการศึกษา", value: totals.years },
          { icon: BookOpen, label: "ภาคเรียน", value: totals.terms },
          { icon: GraduationCap, label: "ห้องเรียน", value: totals.classrooms },
          { icon: Building2, label: "หน่วยงาน", value: totals.departments },
          { icon: UsersRound, label: "ตำแหน่ง", value: totals.positions },
          { icon: BriefcaseBusiness, label: "กลุ่มงานหลัก", value: totals["work-groups"] },
        ]}
      />

      <SectionNav
        activeHref={masterDataHref({ tab: activeTab })}
        items={masterTabs.map((tab) => ({
          href: masterDataHref({ tab: tab.key }),
          label: tab.label,
        }))}
        label="หมวดข้อมูลหลัก"
      />

      {activeTab === "classrooms" ? (
        <ClassroomAdvisorManager initialClassroomId={initialClassroomId} />
      ) : null}

      <section
        aria-labelledby="master-data-list-title"
        className="space-y-4"
      >
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold" id="master-data-list-title">
              {activeTabInfo.label}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeTabInfo.description} ทั้งหมด {total.toLocaleString("th-TH")} รายการ
            </p>
          </div>
          <Button asChild size="sm">
            <Link href={createHref}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              เพิ่ม{activeTabInfo.label}
            </Link>
          </Button>
        </header>

        <div className={listGridClass}>
          <div
            className={`min-w-0 overflow-hidden rounded-lg border bg-card ${
              hasEditor ? "order-2 xl:order-1" : ""
            }`}
          >
            {total === 0 ? (
              <EmptyState
                action={
                  <Button asChild size="sm">
                    <Link href={createHref}>เพิ่มรายการแรก</Link>
                  </Button>
                }
                className="m-4"
                description={`ยังไม่มีข้อมูล${activeTabInfo.label}ในระบบ`}
                title="ยังไม่มีรายการ"
              />
            ) : null}

            {activeTab === "years" && total > 0 ? (
              <>
                <div className="divide-y md:hidden">
                  {visibleYears.map((year) => (
                    <MobileDataRow
                      action={
                        <EditButton
                          href={masterDataHref({ edit: year.id, page, tab: activeTab })}
                          label={`แก้ไขปีการศึกษา ${year.name}`}
                        />
                      }
                      description={dateRange(year.starts_on, year.ends_on)}
                      key={year.id}
                      status={<StatusBadge active={Boolean(year.is_active)} />}
                      title={year.name}
                    />
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table scrollLabel="รายการปีการศึกษา">
                    <TableHeader>
                      <TableRow>
                        <TableHead>ปีการศึกษา</TableHead>
                        <TableHead>ช่วงวันที่</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-20 text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleYears.map((year) => (
                        <TableRow key={year.id}>
                          <TableCell className="font-medium">{year.name}</TableCell>
                          <TableCell>{dateRange(year.starts_on, year.ends_on)}</TableCell>
                          <TableCell>
                            <StatusBadge active={Boolean(year.is_active)} />
                          </TableCell>
                          <TableCell className="text-right">
                            <EditButton
                              href={masterDataHref({ edit: year.id, page, tab: activeTab })}
                              label={`แก้ไขปีการศึกษา ${year.name}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}

            {activeTab === "terms" && total > 0 ? (
              <>
                <div className="divide-y md:hidden">
                  {visibleTerms.map((term) => (
                    <MobileDataRow
                      action={
                        <EditButton
                          href={masterDataHref({ edit: term.id, page, tab: activeTab })}
                          label={`แก้ไขภาคเรียน ${term.term_no} ปี ${term.academic_year_name}`}
                        />
                      }
                      description={dateRange(term.starts_on, term.ends_on)}
                      key={term.id}
                      status={<StatusBadge active={Boolean(term.is_active)} />}
                      title={`${term.academic_year_name} ภาคเรียนที่ ${term.term_no}`}
                    />
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table scrollLabel="รายการภาคเรียน">
                    <TableHeader>
                      <TableRow>
                        <TableHead>ปีการศึกษา</TableHead>
                        <TableHead>ภาคเรียน</TableHead>
                        <TableHead>ช่วงวันที่</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-20 text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleTerms.map((term) => (
                        <TableRow key={term.id}>
                          <TableCell>{term.academic_year_name}</TableCell>
                          <TableCell className="font-medium">{term.term_no}</TableCell>
                          <TableCell>{dateRange(term.starts_on, term.ends_on)}</TableCell>
                          <TableCell>
                            <StatusBadge active={Boolean(term.is_active)} />
                          </TableCell>
                          <TableCell className="text-right">
                            <EditButton
                              href={masterDataHref({ edit: term.id, page, tab: activeTab })}
                              label={`แก้ไขภาคเรียน ${term.term_no} ปี ${term.academic_year_name}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}

            {activeTab === "classrooms" && total > 0 ? (
              <>
                <div className="divide-y md:hidden">
                  {visibleClassrooms.map((classroom) => (
                    <MobileDataRow
                      action={
                        <EditButton
                          href={masterDataHref({ edit: classroom.id, page, tab: activeTab })}
                          label={`แก้ไขห้อง ${classroom.name}`}
                        />
                      }
                      description={classroom.academic_year_name}
                      key={classroom.id}
                      meta={`ระดับชั้น ${classroom.class_level} · ห้อง ${classroom.room}`}
                      title={classroom.name}
                    />
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table scrollLabel="รายการห้องเรียน">
                    <TableHeader>
                      <TableRow>
                        <TableHead>ปีการศึกษา</TableHead>
                        <TableHead>ชื่อห้อง</TableHead>
                        <TableHead>ระดับชั้น</TableHead>
                        <TableHead>เลขห้อง</TableHead>
                        <TableHead className="w-20 text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleClassrooms.map((classroom) => (
                        <TableRow key={classroom.id}>
                          <TableCell>{classroom.academic_year_name}</TableCell>
                          <TableCell className="font-medium">{classroom.name}</TableCell>
                          <TableCell>{classroom.class_level}</TableCell>
                          <TableCell>{classroom.room}</TableCell>
                          <TableCell className="text-right">
                            <EditButton
                              href={masterDataHref({ edit: classroom.id, page, tab: activeTab })}
                              label={`แก้ไขห้อง ${classroom.name}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}

            {activeTab === "departments" && total > 0 ? (
              <>
                <div className="divide-y md:hidden">
                  {visibleDepartments.map((department) => (
                    <MobileDataRow
                      action={
                        <EditButton
                          href={masterDataHref({ edit: department.id, page, tab: activeTab })}
                          label={`แก้ไขหน่วยงาน ${department.name_th}`}
                        />
                      }
                      description={department.description ?? "ไม่มีคำอธิบาย"}
                      key={department.id}
                      meta={`รหัส ${department.code || "-"} · ลำดับ ${department.sort_order}`}
                      status={<StatusBadge active={Boolean(department.is_active)} />}
                      title={department.name_th}
                    />
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table scrollLabel="รายการหน่วยงานบุคลากร">
                    <TableHeader>
                      <TableRow>
                        <TableHead>หน่วยงาน</TableHead>
                        <TableHead>คำอธิบาย</TableHead>
                        <TableHead>ลำดับ</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-20 text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleDepartments.map((department) => (
                        <TableRow key={department.id}>
                          <TableCell>
                            <p className="font-medium">{department.name_th}</p>
                            <p className="text-xs text-muted-foreground">
                              {department.code || "ไม่มีรหัส"}
                            </p>
                          </TableCell>
                          <TableCell className="max-w-sm text-muted-foreground">
                            {department.description ?? "-"}
                          </TableCell>
                          <TableCell>{department.sort_order}</TableCell>
                          <TableCell>
                            <StatusBadge active={Boolean(department.is_active)} />
                          </TableCell>
                          <TableCell className="text-right">
                            <EditButton
                              href={masterDataHref({ edit: department.id, page, tab: activeTab })}
                              label={`แก้ไขหน่วยงาน ${department.name_th}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}

            {activeTab === "positions" && total > 0 ? (
              <>
                <div className="divide-y md:hidden">
                  {visiblePositions.map((position) => (
                    <MobileDataRow
                      action={
                        <EditButton
                          href={masterDataHref({ edit: position.id, page, tab: activeTab })}
                          label={`แก้ไขตำแหน่ง ${position.name_th}`}
                        />
                      }
                      description={
                        positionGroupLabels.get(position.position_group) ??
                        position.position_group
                      }
                      key={position.id}
                      meta={`รหัส ${position.code || "-"} · ลำดับ ${position.sort_order}`}
                      status={<StatusBadge active={Boolean(position.is_active)} />}
                      title={position.name_th}
                    />
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table scrollLabel="รายการตำแหน่งบุคลากร">
                    <TableHeader>
                      <TableRow>
                        <TableHead>ตำแหน่ง</TableHead>
                        <TableHead>ประเภท</TableHead>
                        <TableHead>ลำดับ</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-20 text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visiblePositions.map((position) => (
                        <TableRow key={position.id}>
                          <TableCell>
                            <p className="font-medium">{position.name_th}</p>
                            <p className="text-xs text-muted-foreground">
                              {position.code || "ไม่มีรหัส"}
                            </p>
                          </TableCell>
                          <TableCell>
                            {positionGroupLabels.get(position.position_group) ??
                              position.position_group}
                          </TableCell>
                          <TableCell>{position.sort_order}</TableCell>
                          <TableCell>
                            <StatusBadge active={Boolean(position.is_active)} />
                          </TableCell>
                          <TableCell className="text-right">
                            <EditButton
                              href={masterDataHref({ edit: position.id, page, tab: activeTab })}
                              label={`แก้ไขตำแหน่ง ${position.name_th}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}

            {activeTab === "work-groups" && total > 0 ? (
              <>
                <div className="divide-y md:hidden">
                  {visibleWorkGroups.map((workGroup) => (
                    <MobileDataRow
                      action={
                        <EditButton
                          href={masterDataHref({ edit: workGroup.id, page, tab: activeTab })}
                          label={`แก้ไขกลุ่มงาน ${workGroup.name_th}`}
                        />
                      }
                      description={workGroup.description ?? "ไม่มีคำอธิบาย"}
                      key={workGroup.id}
                      meta={`รหัส ${workGroup.code} · ลำดับ ${workGroup.sort_order}`}
                      status={<StatusBadge active={Boolean(workGroup.is_active)} />}
                      title={workGroup.name_th}
                    />
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table scrollLabel="รายการกลุ่มงานหลัก">
                    <TableHeader>
                      <TableRow>
                        <TableHead>กลุ่มงาน</TableHead>
                        <TableHead>ขอบเขตงาน</TableHead>
                        <TableHead>ลำดับ</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-20 text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleWorkGroups.map((workGroup) => (
                        <TableRow key={workGroup.id}>
                          <TableCell>
                            <p className="font-medium">{workGroup.name_th}</p>
                            <p className="text-xs text-muted-foreground">{workGroup.code}</p>
                          </TableCell>
                          <TableCell className="max-w-sm text-muted-foreground">
                            {workGroup.description ?? "-"}
                          </TableCell>
                          <TableCell>{workGroup.sort_order}</TableCell>
                          <TableCell>
                            <StatusBadge active={Boolean(workGroup.is_active)} />
                          </TableCell>
                          <TableCell className="text-right">
                            <EditButton
                              href={masterDataHref({ edit: workGroup.id, page, tab: activeTab })}
                              label={`แก้ไขกลุ่มงาน ${workGroup.name_th}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}

            {total > 0 ? (
              <PaginationControls
                currentPage={page}
                pageSize={PAGE_SIZE}
                params={{ tab: activeTab }}
                pathname={MASTER_DATA_PATH}
                total={total}
              />
            ) : null}
          </div>

          {hasEditor ? (
            <div className="order-1 xl:order-2">
              <EditorPanel
                closeHref={closeHref}
                description={
                  isCreating
                    ? "กรอกข้อมูลที่จำเป็นแล้วบันทึก รายการใหม่จะปรากฏในหมวดนี้"
                    : "แก้ไขเฉพาะข้อมูลที่ต้องการแล้วกดบันทึก"
                }
                title={editorTitle}
              >
                {editorContent}
              </EditorPanel>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
