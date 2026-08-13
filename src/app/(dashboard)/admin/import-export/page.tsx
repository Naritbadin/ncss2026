import { Download, FileSpreadsheet, Info } from "lucide-react";

import { ImportWorkflowCard } from "@/components/import-workflow-card";
import { DmcImportWorkflowCard } from "@/components/dmc-import-workflow-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import {
  importExampleRow,
  staffImportColumns,
  staffImportExample,
  studentImportColumns,
  studentImportExample,
} from "@/lib/import-columns";

const studentSampleCsv = toCsv(
  [...studentImportColumns],
  [importExampleRow(studentImportColumns, studentImportExample)],
).replace(/^\uFEFF/, "");
const staffSampleCsv = toCsv(
  [...staffImportColumns],
  [importExampleRow(staffImportColumns, staffImportExample)],
).replace(/^\uFEFF/, "");

export default async function ImportExportPage() {
  await requireRole(["admin"]);

  return (
    <div className="space-y-6">
      <PageHeader
        description="ตรวจสอบไฟล์ก่อนบันทึกจริง แสดงข้อผิดพลาดเป็นภาษาไทย และสรุปผลหลังนำเข้าเพื่อให้ตรวจสอบย้อนหลังง่าย"
        eyebrow="ทะเบียนกลาง"
        title="Import / Export"
      />

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <DmcImportWorkflowCard />

          <ImportWorkflowCard
            description="ใช้เมื่อต้องเพิ่มหรือปรับห้องเรียน/เลขที่ของนักเรียนจำนวนมากในปีการศึกษาปัจจุบัน"
            kind="students"
            sampleCsv={studentSampleCsv}
            supportedColumns={studentImportColumns.join(", ")}
            templateHref="/admin/import-export/student-template.csv"
            title="Import นักเรียน"
          />

          <ImportWorkflowCard
            description="เพิ่มหรือปรับข้อมูลบุคลากรแบบหลายรายการ โดยไม่รับรหัสผ่านผ่าน CSV บัญชีใหม่ต้องตั้งรหัสผ่านจากเมนูผู้ดูแลระบบหลังนำเข้า"
            kind="staff"
            sampleCsv={staffSampleCsv}
            supportedColumns={staffImportColumns.join(", ")}
            templateHref="/admin/import-export/staff-template.csv"
            title="Import บุคลากร"
          />
        </div>

        <aside className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-5 w-5" />
                Export CSV
              </CardTitle>
              <CardDescription>
                ดาวน์โหลดข้อมูลจริงจากระบบเป็น CSV UTF-8 เปิดด้วย Excel ได้โดยภาษาไทยไม่เพี้ยน
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button asChild className="w-full justify-start" variant="outline">
                <a download href="/admin/import-export/students.csv">
                  <FileSpreadsheet className="h-4 w-4" />
                  Export นักเรียนปีปัจจุบัน
                </a>
              </Button>
              <Button asChild className="w-full justify-start" variant="outline">
                <a download href="/admin/import-export/staff.csv">
                  <FileSpreadsheet className="h-4 w-4" />
                  Export บุคลากรทั้งหมด
                </a>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="h-5 w-5" />
                วิธีใช้งานที่แนะนำ
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>1. ดาวน์โหลด template แล้วกรอกข้อมูลใน Excel หรือ Google Sheets</p>
              <p>2. บันทึกเป็น CSV UTF-8 เพื่อรักษาภาษาไทย</p>
              <p>3. กดตรวจสอบข้อมูลก่อน ระบบจะแสดงรายการเพิ่มใหม่/อัปเดตและข้อผิดพลาดรายแถว</p>
              <p>4. เมื่อตรวจแล้วไม่มีข้อผิดพลาด จึงกดยืนยันนำเข้าจริง ระบบจะบันทึก audit log</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
