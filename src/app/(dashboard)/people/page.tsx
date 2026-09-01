import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  GraduationCap,
  IdCard,
  RotateCcw,
  Search,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import {
  directoryQuery,
  directoryType,
  getPeopleDirectoryContext,
  getStaffDirectory,
  getStudentDirectory,
  type StaffDirectoryPerson,
  type StudentDirectoryPerson,
} from "@/lib/people-directory";

export const dynamic = "force-dynamic";

type Props = {
  searchParams?: Promise<{
    classLevel?: string;
    classroomId?: string;
    page?: string;
    q?: string;
    type?: string;
  }>;
};

const PAGE_SIZE = 25;

function number(value: number) {
  return value.toLocaleString("th-TH");
}

function genderLabel(value: StudentDirectoryPerson["gender"]) {
  if (value === "M") return "ชาย";
  if (value === "F") return "หญิง";
  return "ยังไม่ระบุ";
}

function roleLabel(value: StaffDirectoryPerson["role"]) {
  if (value === "admin") return "ผู้ดูแลระบบ";
  if (value === "executive") return "ผู้บริหาร";
  return "ครู/บุคลากร";
}

export default async function PeoplePage({ searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const params = await searchParams;
  const type = viewer.role === "trainee" ? "students" : directoryType(params?.type);
  const query = directoryQuery(params?.q);
  const requestedPage = pageParam(params?.page);
  const context = await getPeopleDirectoryContext();
  const classLevel = context.levels.includes(String(params?.classLevel ?? ""))
    ? String(params?.classLevel)
    : "";
  const requestedClassroomId = Number(params?.classroomId ?? 0);
  const selectedClassroom = context.classrooms.find(
    (classroom) =>
      classroom.id === requestedClassroomId &&
      (!classLevel || classroom.classLevel === classLevel),
  ) ?? null;
  const classroomId = selectedClassroom?.id ?? 0;
  const classroomOptions = classLevel
    ? context.classrooms.filter((classroom) => classroom.classLevel === classLevel)
    : context.classrooms;
  const studentResult = type === "students" && context.activeYear
    ? await getStudentDirectory({
        academicYearId: context.activeYear.id,
        classLevel,
        classroomId,
        page: requestedPage,
        pageSize: PAGE_SIZE,
        query,
        sensitiveFields: viewer.role !== "trainee",
      })
    : null;
  const staffResult = type === "staff"
    ? await getStaffDirectory({
        page: requestedPage,
        pageSize: PAGE_SIZE,
        query,
      })
    : null;
  const hasFilters = Boolean(query || classLevel || classroomId);
  const paginationParams = {
    classLevel: classLevel || undefined,
    classroomId: classroomId ? String(classroomId) : undefined,
    q: query || undefined,
    type,
  };
  const studentStats = [
    {
      icon: GraduationCap,
      label: "นักเรียนปัจจุบัน",
      value: number(studentResult?.allTotal ?? 0),
    },
    {
      icon: Building2,
      label: "ระดับชั้น",
      value: number(context.levels.length),
    },
    {
      icon: IdCard,
      label: "ห้องเรียน",
      value: number(context.classrooms.length),
    },
    {
      icon: Search,
      label: "ผลลัพธ์",
      value: number(studentResult?.total ?? 0),
    },
  ];
  const staffStats = [
    {
      icon: UsersRound,
      label: "บุคลากรปัจจุบัน",
      value: number(staffResult?.summary.total ?? 0),
    },
    {
      icon: UserRound,
      label: "ครู/บุคลากร",
      value: number(staffResult?.summary.teacherCount ?? 0),
    },
    {
      icon: BriefcaseBusiness,
      label: "ผู้บริหาร",
      value: number(staffResult?.summary.executiveCount ?? 0),
    },
    {
      icon: ShieldCheck,
      label: "ผู้ดูแลระบบ",
      value: number(staffResult?.summary.adminCount ?? 0),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        actions={(
          <>
            {type === "students" && viewer.role !== "trainee" ? (
              <Button asChild variant="outline">
                <Link href="/information">
                  <BarChart3 className="h-4 w-4" />
                  สารสนเทศนักเรียน
                </Link>
              </Button>
            ) : null}
            {viewer.role === "admin" ? (
              <Button asChild variant="outline">
                <Link href="/admin/people">
                  <ShieldCheck className="h-4 w-4" />
                  ทะเบียนกลาง
                </Link>
              </Button>
            ) : null}
          </>
        )}
        description={type === "students"
          ? `ทะเบียนนักเรียนที่กำลังศึกษา${context.activeYear ? ` ปีการศึกษา ${context.activeYear.name}` : ""}`
          : "ข้อมูลสาธารณะภายในของบุคลากรที่ปฏิบัติงานปัจจุบัน"}
        eyebrow="ข้อมูลรายบุคคล"
        title={type === "students" ? "ค้นหาข้อมูลนักเรียน" : "ค้นหาข้อมูลบุคลากร"}
      />

      <nav
        aria-label="ประเภทข้อมูลบุคคล"
        className="inline-flex w-full rounded-lg border bg-card p-1 sm:w-auto"
      >
        {viewer.role !== "trainee" ? <Button
          asChild
          className="flex-1 sm:flex-none"
          size="sm"
          variant={type === "students" ? "default" : "ghost"}
        >
          <Link href="/people?type=students">
            <GraduationCap className="h-4 w-4" />
            นักเรียน
          </Link>
        </Button> : null}
        <Button
          asChild
          className="flex-1 sm:flex-none"
          size="sm"
          variant={type === "staff" ? "default" : "ghost"}
        >
          <Link href="/people?type=staff">
            <UserRound className="h-4 w-4" />
            บุคลากร
          </Link>
        </Button>
      </nav>

      <DirectoryStats items={type === "students" ? studentStats : staffStats} />

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5 text-brand" />
            {type === "students" ? "ค้นหาและกรองนักเรียน" : "ค้นหาบุคลากร"}
          </CardTitle>
          <CardDescription>
            {type === "students"
              ? "ค้นหาจากชื่อ รหัสนักเรียน เลขประจำตัวประชาชน ชื่อเล่น หรือเบอร์โทรศัพท์"
              : "ค้นหาจากชื่อ รหัสบุคลากร ตำแหน่ง หรือกลุ่มสาระ/หน่วยงาน"}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 sm:pt-6">
          <form
            className={type === "students"
              ? "grid gap-3 lg:grid-cols-[minmax(260px,1.2fr)_180px_220px_auto]"
              : "grid gap-3 lg:grid-cols-[minmax(280px,1fr)_auto]"}
          >
            <input name="type" type="hidden" value={type} />
            <Field label={type === "students" ? "คำค้นนักเรียน" : "คำค้นบุคลากร"}>
              <Input
                defaultValue={query}
                name="q"
                placeholder={type === "students"
                  ? "ชื่อ รหัสนักเรียน เลขประชาชน หรือเบอร์โทร"
                  : "ชื่อ รหัสบุคลากร ตำแหน่ง หรือกลุ่มสาระ"}
              />
            </Field>
            {type === "students" ? (
              <>
                <Field label="ระดับชั้น">
                  <Select defaultValue={classLevel} name="classLevel">
                    <option value="">ทุกระดับชั้น</option>
                    {context.levels.map((level) => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="ห้องเรียน">
                  <Select defaultValue={classroomId ? String(classroomId) : ""} name="classroomId">
                    <option value="">ทุกห้องเรียน</option>
                    {classroomOptions.map((classroom) => (
                      <option key={classroom.id} value={classroom.id}>ห้อง {classroom.name}</option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : null}
            <div className="flex items-end gap-2">
              <Button className="flex-1 lg:flex-none" type="submit">
                <Search className="h-4 w-4" />
                ค้นหา
              </Button>
              {hasFilters ? (
                <Button asChild aria-label="ล้างตัวกรอง" size="icon" variant="outline">
                  <Link href={`/people?type=${type}`}>
                    <RotateCcw className="h-4 w-4" />
                  </Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {type === "students" ? (
        <StudentResults
          activeYearName={context.activeYear?.name ?? null}
          filters={{ classLevel, classroomName: selectedClassroom?.name ?? null, query }}
          page={studentResult?.page ?? 1}
          paginationParams={paginationParams}
          people={studentResult?.people ?? []}
          total={studentResult?.total ?? 0}
        />
      ) : (
        <StaffResults
          page={staffResult?.page ?? 1}
          paginationParams={paginationParams}
          people={staffResult?.people ?? []}
          query={query}
          total={staffResult?.total ?? 0}
        />
      )}
    </div>
  );
}

function DirectoryStats({
  items,
}: {
  items: Array<{ icon: LucideIcon; label: string; value: string }>;
}) {
  const borders = [
    "border-b border-r lg:border-b-0",
    "border-b lg:border-b-0 lg:border-r",
    "border-r lg:border-r",
    "",
  ];
  return (
    <section className="grid grid-cols-2 overflow-hidden rounded-lg border bg-card lg:grid-cols-4">
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <div className={`flex min-h-24 items-center gap-3 px-4 py-4 sm:px-5 ${borders[index]}`} key={item.label}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">{item.value}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function StudentResults({
  activeYearName,
  filters,
  page,
  paginationParams,
  people,
  total,
}: {
  activeYearName: string | null;
  filters: { classLevel: string; classroomName: string | null; query: string };
  page: number;
  paginationParams: Record<string, string | undefined>;
  people: StudentDirectoryPerson[];
  total: number;
}) {
  const scope = [
    filters.classLevel ? `ระดับชั้น ${filters.classLevel}` : null,
    filters.classroomName ? `ห้อง ${filters.classroomName}` : null,
    filters.query ? `คำค้น “${filters.query}”` : null,
  ].filter(Boolean).join(" · ");

  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>รายชื่อนักเรียน</CardTitle>
            <CardDescription>
              {scope || (activeYearName ? `นักเรียนที่กำลังศึกษา ปีการศึกษา ${activeYearName}` : "ยังไม่มีปีการศึกษาปัจจุบัน")}
            </CardDescription>
          </div>
          <span className="w-fit rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-foreground">
            {number(total)} คน
          </span>
        </div>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        {people.length ? (
          <>
            <div className="divide-y lg:hidden">
              {people.map((student) => (
                <Link
                  className="group block px-4 py-4 transition-colors hover:bg-table-row-hover focus-visible:bg-table-row-hover focus-visible:outline-none"
                  href={`/people/students/${student.id}`}
                  key={student.id}
                >
                  <div className="flex items-start gap-3">
                    <ProfilePhoto
                      code={student.code}
                      name={student.fullname}
                      personType="students"
                      size="list"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold">{student.fullname}</h3>
                          <p className="mt-0.5 text-sm text-muted-foreground">{student.code}</p>
                        </div>
                        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-brand transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                        <div><dt className="text-muted-foreground">ห้อง</dt><dd className="font-medium">{student.classroomName}</dd></div>
                        <div><dt className="text-muted-foreground">เลขที่</dt><dd className="font-medium">{student.studentNumber ?? "-"}</dd></div>
                        <div><dt className="text-muted-foreground">เพศ</dt><dd className="font-medium">{genderLabel(student.gender)}</dd></div>
                      </dl>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            <div className="hidden overflow-x-auto lg:block">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">เลขที่</TableHead>
                    <TableHead>นักเรียน</TableHead>
                    <TableHead>ระดับชั้น/ห้อง</TableHead>
                    <TableHead>เพศ</TableHead>
                    <TableHead>เบอร์โทรศัพท์</TableHead>
                    <TableHead className="text-right">รายละเอียด</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell className="font-medium tabular-nums">{student.studentNumber ?? "-"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProfilePhoto
                            code={student.code}
                            name={student.fullname}
                            personType="students"
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-medium">{student.fullname}</p>
                            <p className="text-xs text-muted-foreground">{student.code}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{student.classLevel} · ห้อง {student.classroomName}</TableCell>
                      <TableCell>{genderLabel(student.gender)}</TableCell>
                      <TableCell>{student.phoneNumber ?? "-"}</TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/people/students/${student.id}`}>
                            เปิดข้อมูล <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        ) : (
          <EmptyState
            className="m-5 sm:m-6"
            description="ไม่พบนักเรียนที่ตรงกับคำค้นและตัวกรองปัจจุบัน"
            icon={GraduationCap}
            title="ไม่พบข้อมูลนักเรียน"
          />
        )}
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={paginationParams}
          pathname="/people"
          total={total}
        />
      </CardContent>
    </Card>
  );
}

function StaffResults({
  page,
  paginationParams,
  people,
  query,
  total,
}: {
  page: number;
  paginationParams: Record<string, string | undefined>;
  people: StaffDirectoryPerson[];
  query: string;
  total: number;
}) {
  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>รายชื่อบุคลากร</CardTitle>
            <CardDescription>
              {query ? `ผลการค้นหา “${query}”` : "บุคลากรที่ปฏิบัติงานปัจจุบัน"}
            </CardDescription>
          </div>
          <span className="w-fit rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-foreground">
            {number(total)} คน
          </span>
        </div>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        {people.length ? (
          <>
            <div className="divide-y lg:hidden">
              {people.map((person) => (
                <Link
                  className="group block px-4 py-4 transition-colors hover:bg-table-row-hover focus-visible:bg-table-row-hover focus-visible:outline-none"
                  href={`/people/staff/${person.id}`}
                  key={person.id}
                >
                  <div className="flex items-start gap-3">
                    <ProfilePhoto code={person.code} name={person.fullname} personType="staff" size="list" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold">{person.fullname}</h3>
                          <p className="mt-0.5 truncate text-sm text-muted-foreground">
                            {person.positionName} · {person.departmentName ?? "ยังไม่ระบุหน่วยงาน"}
                          </p>
                        </div>
                        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-brand transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div><dt className="text-muted-foreground">รหัส</dt><dd className="font-medium">{person.code}</dd></div>
                        <div><dt className="text-muted-foreground">ประเภท</dt><dd className="font-medium">{roleLabel(person.role)}</dd></div>
                      </dl>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            <div className="hidden overflow-x-auto lg:block">
              <Table className="min-w-[980px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>บุคลากร</TableHead>
                    <TableHead>รหัส</TableHead>
                    <TableHead>ตำแหน่ง</TableHead>
                    <TableHead>กลุ่มสาระ/หน่วยงาน</TableHead>
                    <TableHead>ติดต่อ</TableHead>
                    <TableHead className="text-right">รายละเอียด</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((person) => (
                    <TableRow key={person.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProfilePhoto code={person.code} name={person.fullname} personType="staff" size="sm" />
                          <div>
                            <p className="font-medium">{person.fullname}</p>
                            <p className="text-xs text-muted-foreground">{roleLabel(person.role)}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{person.code}</TableCell>
                      <TableCell>{person.positionName}</TableCell>
                      <TableCell>{person.departmentName ?? "-"}</TableCell>
                      <TableCell>
                        <p>{person.phoneNumber ?? "-"}</p>
                        {person.email ? <p className="text-xs text-muted-foreground">{person.email}</p> : null}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/people/staff/${person.id}`}>
                            เปิดข้อมูล <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        ) : (
          <EmptyState
            className="m-5 sm:m-6"
            description="ไม่พบบุคลากรที่ตรงกับคำค้นปัจจุบัน"
            icon={UserRound}
            title="ไม่พบข้อมูลบุคลากร"
          />
        )}
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={paginationParams}
          pathname="/people"
          total={total}
        />
      </CardContent>
    </Card>
  );
}

function Field({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}
