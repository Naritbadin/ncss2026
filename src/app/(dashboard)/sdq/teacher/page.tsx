import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ClipboardList } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type StudentStatusRow = RowDataPacket & {
  student_id: number;
  student_code: string;
  fullname: string;
  classroom_name: string;
  student_done: number;
  parent_done: number;
  teacher_done: number;
};

type SummaryRow = RowDataPacket & {
  completed: number | null;
  total: number;
};

type TeacherSdqPageProps = {
  searchParams?: Promise<{ page?: string }>;
};

const PAGE_SIZE = 25;

export default async function TeacherSdqPage({ searchParams }: TeacherSdqPageProps) {
  const user = await requireRole(["admin", "teacher"]);
  const params = await searchParams;
  const page = pageParam(params?.page);
  const offset = (page - 1) * PAGE_SIZE;
  const queryParams = { isAdmin: user.role === "admin", userId: user.id };
  const baseQuery = `FROM students s
     INNER JOIN student_enrollments se ON se.student_id = s.id
     INNER JOIN classrooms c ON c.id = se.classroom_id
     INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
     LEFT JOIN sdq_rounds r
      ON r.status = 'open'
      AND r.starts_on <= CURRENT_DATE()
      AND r.ends_on >= CURRENT_DATE()
     LEFT JOIN sdq_assessments a
      ON a.student_id = s.id
      AND a.round_id = r.id
      AND a.status = 'submitted'
     WHERE s.deleted_at IS NULL
      AND (:isAdmin = TRUE OR EXISTS (
        SELECT 1
        FROM classroom_advisors ca
        WHERE ca.classroom_id = c.id
         AND ca.teacher_user_id = :userId
      ))`;
  const [summaryRows] = await db.execute<SummaryRow[]>(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN student_done = 1 AND parent_done = 1 AND teacher_done = 1 THEN 1 ELSE 0 END) completed
     FROM (
      SELECT s.id student_id,
             MAX(CASE WHEN a.evaluator_role = 'student' THEN 1 ELSE 0 END) student_done,
             MAX(CASE WHEN a.evaluator_role = 'parent' THEN 1 ELSE 0 END) parent_done,
             MAX(CASE WHEN a.evaluator_role = 'teacher' THEN 1 ELSE 0 END) teacher_done
      ${baseQuery}
      GROUP BY s.id
     ) status_rows`,
    queryParams,
  );
  const [rows] = await db.execute<StudentStatusRow[]>(
    `SELECT s.id student_id,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            c.name classroom_name,
            MAX(CASE WHEN a.evaluator_role = 'student' THEN 1 ELSE 0 END) student_done,
            MAX(CASE WHEN a.evaluator_role = 'parent' THEN 1 ELSE 0 END) parent_done,
            MAX(CASE WHEN a.evaluator_role = 'teacher' THEN 1 ELSE 0 END) teacher_done
     ${baseQuery}
     GROUP BY s.id, s.student_code, s.prefix, s.firstname, s.lastname, c.name, c.class_level, c.room, se.student_number
     ORDER BY c.class_level, c.room, se.student_number, s.firstname
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    queryParams,
  );
  const total = Number(summaryRows[0]?.total ?? 0);
  const completed = Number(summaryRows[0]?.completed ?? 0);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">แบบประเมิน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ครูประเมินนักเรียนที่ปรึกษา</h1>
        <p className="mt-1 text-sm text-muted-foreground">ติดตามสถานะการประเมิน 3 บทบาท และประเมินนักเรียนในห้องที่รับผิดชอบ</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="นักเรียนทั้งหมด" value={rows.length} />
        <Metric label="ครบ 3 บทบาท" value={completed} />
        <Metric label="ยังไม่ครบ" value={rows.length - completed} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            รายชื่อนักเรียน
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 md:hidden">
            {rows.map((row) => (
              <div className="rounded-md border p-4" key={row.student_id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{row.fullname}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{row.classroom_name} · {row.student_code}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">นักเรียน</p>
                    <Done done={Boolean(row.student_done)} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">ผู้ปกครอง</p>
                    <Done done={Boolean(row.parent_done)} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">ครู</p>
                    <Done done={Boolean(row.teacher_done)} />
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Button asChild className="min-h-11 w-full" variant="outline">
                    <Link href={`/sdq/teacher/students/${row.student_id}`}>
                      ดูผล
                    </Link>
                  </Button>
                  <Button asChild className="min-h-11 w-full" variant={row.teacher_done ? "outline" : "default"}>
                    <Link href={`/sdq/teacher/assess/${row.student_id}`}>
                      {row.teacher_done ? "ดูสถานะ" : "ประเมิน"}
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ห้อง</TableHead>
                  <TableHead>รหัส</TableHead>
                  <TableHead>ชื่อ-สกุล</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>ผู้ปกครอง</TableHead>
                  <TableHead>ครู</TableHead>
                  <TableHead>ดำเนินการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.student_id}>
                    <TableCell>{row.classroom_name}</TableCell>
                    <TableCell>{row.student_code}</TableCell>
                    <TableCell>{row.fullname}</TableCell>
                    <TableCell><Done done={Boolean(row.student_done)} /></TableCell>
                    <TableCell><Done done={Boolean(row.parent_done)} /></TableCell>
                    <TableCell><Done done={Boolean(row.teacher_done)} /></TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/sdq/teacher/students/${row.student_id}`}>
                            ดูผล
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant={row.teacher_done ? "outline" : "default"}>
                          <Link href={`/sdq/teacher/assess/${row.student_id}`}>
                            {row.teacher_done ? "ดูสถานะ" : "ประเมิน"}
                          </Link>
                        </Button>
                      </div>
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
            pathname="/sdq/teacher"
            total={total}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function Done({ done }: { done: boolean }) {
  return <StatusBadge status={done ? "ส่งแล้ว" : "ยังไม่ส่ง"} />;
}
