import { Download, FileSpreadsheet, Info } from "lucide-react";

import { ImportWorkflowCard } from "@/components/import-workflow-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";

const studentSampleCsv = `student_code,prefix,firstname,lastname,classroom_name,student_number,citizen_id
68001,เด็กชาย,ตัวอย่าง,นักเรียน,ม.1/1,1,
68002,เด็กหญิง,ทดลอง,ระบบ,ม.1/1,2,`;

const staffSampleCsv = `employee_code,username,password,role,prefix,firstname,lastname,position_name,department_name,employment_type,phone_number,email
T028,t028,12345678,teacher,นาย,ตัวอย่าง,บุคลากร,ครู,ภาษาไทย,civil_servant,,
E001,exec01,12345678,executive,นาย,ผู้บริหาร,ตัวอย่าง,ผู้อำนวยการ,บริหาร,civil_servant,,`;

export default async function ImportExportPage() {
  await requireRole(["admin"]);

  return (
    <div className="space-y-6">
      <PageHeader
        description="ตรวจสอบไฟล์ก่อนบันทึกจริง แสดงข้อผิดพลาดเป็นภาษาไทย และสรุปผลหลังนำเข้าเพื่อให้ตรวจสอบย้อนหลังง่าย"
        eyebrow="ทะเบียนกลาง"
        title="Import / Export"
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <ImportWorkflowCard
            description="ใช้เมื่อต้องเพิ่มหรือปรับห้องเรียน/เลขที่ของนักเรียนจำนวนมากในปีการศึกษาปัจจุบัน"
            kind="students"
            sampleCsv={studentSampleCsv}
            supportedColumns="student_code, prefix, firstname, lastname, classroom_name, student_number, citizen_id"
            templateHref="/admin/import-export/student-template.csv"
            title="Import นักเรียน"
          />

          <ImportWorkflowCard
            description="ใช้เมื่อต้องเพิ่มครู/บุคลากรใหม่ หรือปรับตำแหน่ง กลุ่มสาระ เบอร์โทร และอีเมลแบบหลายรายการ"
            kind="staff"
            sampleCsv={staffSampleCsv}
            supportedColumns="employee_code, username, password, role, prefix, firstname, lastname, position_name, department_name, employment_type, phone_number, email"
            templateHref="/admin/import-export/staff-template.csv"
            title="Import บุคลากร"
          />
        </div>

        <aside className="space-y-6">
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
