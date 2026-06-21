import { Download, FileSpreadsheet, Upload } from "lucide-react";

import { importStudentsCsvAction } from "@/actions/registry";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth";

const sampleCsv = `student_code,prefix,firstname,lastname,classroom_name,student_number,citizen_id
68001,เด็กชาย,ตัวอย่าง,นักเรียน,ม.1/1,1,
68002,เด็กหญิง,ทดลอง,ระบบ,ม.1/1,2,`;

export default async function ImportExportPage() {
  await requireRole(["admin"]);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">นำเข้าและส่งออกข้อมูล</p>
        <h2 className="mt-1 text-2xl font-semibold">Import / Export</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          ใช้สำหรับเตรียมข้อมูลทะเบียนจากไฟล์ CSV และส่งออกข้อมูลปัจจุบันไปตรวจต่อใน Excel
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Upload className="h-5 w-5" />Import นักเรียน CSV</CardTitle>
            <CardDescription>วางข้อมูล CSV จาก Excel โดยใช้รูปแบบคอลัมน์มาตรฐานของระบบ</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={importStudentsCsvAction} className="space-y-3">
              <div className="rounded-md border bg-muted/40 p-4 text-sm">
                <p className="font-medium">รูปแบบคอลัมน์ที่รองรับ</p>
                <p className="mt-1 break-words text-muted-foreground">
                  student_code, prefix, firstname, lastname, classroom_name, student_number, citizen_id
                </p>
              </div>
              <label className="space-y-1.5 text-sm font-medium">
                <span>CSV</span>
                <textarea
                  className="min-h-56 w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  defaultValue={sampleCsv}
                  name="csv"
                  required
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>เหตุผล</span>
                <Input name="reason" placeholder="เช่น นำเข้าข้อมูลนักเรียนเข้าใหม่จากไฟล์ทะเบียน" required />
              </label>
              <ConfirmSubmitButton confirmMessage="ยืนยันนำเข้าข้อมูลนักเรียนจาก CSV ใช่ไหม? ควรตรวจรูปแบบข้อมูลให้ถูกต้องก่อนดำเนินการ" pendingText="กำลังนำเข้า">นำเข้านักเรียน</ConfirmSubmitButton>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Download className="h-5 w-5" />Export CSV</CardTitle>
            <CardDescription>ดาวน์โหลดข้อมูลปีปัจจุบันเพื่อสำรอง ตรวจสอบ หรือจัดทำรายงานภายนอกระบบ</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <Button asChild className="w-full justify-start" variant="outline">
                <a download href="/admin/import-export/students.csv">
                  <FileSpreadsheet className="h-4 w-4" />
                  Export นักเรียนปีปัจจุบัน
                </a>
              </Button>
              <Button asChild className="w-full justify-start" variant="outline">
                <a download href="/admin/import-export/staff.csv">
                  <FileSpreadsheet className="h-4 w-4" />
                  Export บุคลากร
                </a>
              </Button>
            </div>
            <div className="rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-card-foreground">คำแนะนำ</p>
              <p className="mt-1">ถ้าแก้ไขใน Excel แล้วนำกลับเข้า ควรบันทึกเป็น CSV UTF-8 เพื่อไม่ให้ภาษาไทยเพี้ยน</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
